import os
import json
from datetime import datetime
from typing import Dict, Any, List, Optional
import joblib
import pandas as pd
import numpy as np
from sqlalchemy.orm import Session
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor, ExtraTreesRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.inspection import permutation_importance

from app.core.config import settings
from app.db.database import SessionLocal
from app.models.models import AirQualityObservation, ModelMetadata, Station
from app.ml.preprocessing import (
    clean_missing_observations,
    create_engineered_features,
    chronological_train_test_split,
    impute_weather_split,
    FEATURE_COLUMNS,
)
from app.ml.evaluate import compute_regression_metrics, compute_residual_diagnostics


SUPPORTED_MODEL_TYPES = ("HistGradientBoosting", "RandomForest", "ExtraTrees", "Ridge")


def _build_regressor(model_type: str):
    if model_type == "RandomForest":
        return RandomForestRegressor(
            n_estimators=100,
            max_depth=16,
            min_samples_split=4,
            n_jobs=-1,
            random_state=42,
        )
    if model_type == "ExtraTrees":
        return ExtraTreesRegressor(
            n_estimators=100,
            max_depth=18,
            min_samples_split=4,
            n_jobs=-1,
            random_state=42,
        )
    if model_type == "Ridge":
        return Pipeline([
            ("scaler", StandardScaler()),
            ("regressor", Ridge(alpha=1.0, random_state=42)),
        ])
    return HistGradientBoostingRegressor(
        max_iter=150,
        learning_rate=0.08,
        max_depth=12,
        random_state=42,
    )


def _compute_feature_importances(model, X_test: pd.DataFrame, y_test: pd.Series) -> List[Dict[str, Any]]:
    """Compute normalized permutation importance on the held-out chronological test set."""
    if len(X_test) == 0:
        return []
    sample_n = min(len(X_test), 1500)
    X_eval = X_test.iloc[:sample_n]
    y_eval = y_test.iloc[:sample_n]
    perm = permutation_importance(model, X_eval, y_eval, n_repeats=5, random_state=42, n_jobs=-1)
    raw = np.maximum(perm.importances_mean, 0.0)
    total = float(raw.sum())
    importances = []
    for col, val in zip(FEATURE_COLUMNS, raw):
        norm = round(float(val / total), 4) if total > 0 else round(1.0 / len(FEATURE_COLUMNS), 4)
        importances.append({"feature": col, "importance": norm})
    importances.sort(key=lambda item: item["importance"], reverse=True)
    return importances

def train_and_save_model(
    model_type: str = "HistGradientBoosting",
    test_ratio: float = 0.2,
    target_col: str = "aqi"
) -> Dict[str, Any]:
    """
    Trains a high-performance machine learning model on historical observations
    using strict chronological validation and quantiles for confidence bounds.
    """
    db: Session = SessionLocal()
    try:
        # Load observations from DB
        query = db.query(AirQualityObservation).order_by(AirQualityObservation.timestamp.asc())
        data = [
            {
                "timestamp": obs.timestamp,
                "station_id": obs.station_id,
                "aqi": obs.aqi,
                "pm25": obs.pm25,
                "pm10": obs.pm10,
                "no2": obs.no2,
                "so2": obs.so2,
                "co": obs.co,
                "o3": obs.o3,
                "temperature": obs.temperature,
                "humidity": obs.humidity,
                "wind_speed": obs.wind_speed,
                "rainfall": obs.rainfall,
            }
            for obs in query.all()
        ]

        if len(data) < 200:
            raise ValueError(f"Insufficient training observations: found {len(data)}, required at least 200.")

        raw_df = pd.DataFrame(data)
        cleaned_df, data_quality = clean_missing_observations(raw_df)
        feat_df = create_engineered_features(cleaned_df, impute_weather=False)

        train_df, test_df = chronological_train_test_split(feat_df, test_ratio=test_ratio)
        train_df, test_df = impute_weather_split(train_df, test_df)

        X_train = train_df[FEATURE_COLUMNS]
        y_train = train_df[target_col]
        X_test = test_df[FEATURE_COLUMNS]
        y_test = test_df[target_col]

        # 1. Baseline Models (Mean + Lag-1 Persistence + Lag-24 Seasonal Persistence)
        dummy = DummyRegressor(strategy="mean")
        dummy.fit(X_train, y_train)
        dummy_preds = dummy.predict(X_test)
        lag1_preds = test_df["aqi_lag_1"].values if target_col == "aqi" and "aqi_lag_1" in test_df.columns else None
        lag24_preds = test_df["aqi_lag_24"].values if target_col == "aqi" and "aqi_lag_24" in test_df.columns else None

        # 2. Main Selected Model
        if model_type not in SUPPORTED_MODEL_TYPES:
            model_type = "HistGradientBoosting"
        main_model = _build_regressor(model_type)
        main_model.fit(X_train, y_train)
        preds = main_model.predict(X_test)

        # 3. Defensible Quantile Models for Uncertainty / Prediction Intervals
        lower_model = HistGradientBoostingRegressor(
            loss="quantile", quantile=0.10, max_iter=80, max_depth=8, random_state=42
        )
        lower_model.fit(X_train, y_train)

        upper_model = HistGradientBoostingRegressor(
            loss="quantile", quantile=0.90, max_iter=80, max_depth=8, random_state=42
        )
        upper_model.fit(X_train, y_train)

        # 4. Evaluate performance, residual diagnostics & compute permutation feature importance
        metrics = compute_regression_metrics(
            y_test.values,
            preds,
            baseline_pred=dummy_preds,
            persistence_lag1_pred=lag1_preds,
            persistence_lag24_pred=lag24_preds,
        )
        residuals = compute_residual_diagnostics(y_test.values, preds)
        feature_importances = _compute_feature_importances(main_model, X_test, y_test)

        # 5. Dedicated PM2.5 and PM10 forecasting sub-models
        pm25_model = None
        pm10_model = None
        pm25_metrics = None
        pm10_metrics = None

        pm25_train_mask = train_df["pm25"].notna()
        pm25_test_mask = test_df["pm25"].notna()
        if pm25_train_mask.sum() >= 100 and pm25_test_mask.sum() >= 20:
            pm25_model = _build_regressor(model_type)
            pm25_model.fit(X_train[pm25_train_mask], train_df.loc[pm25_train_mask, "pm25"])
            pm25_preds = pm25_model.predict(X_test[pm25_test_mask])
            pm25_metrics = compute_regression_metrics(
                test_df.loc[pm25_test_mask, "pm25"].values, pm25_preds
            )

        pm10_train_mask = train_df["pm10"].notna()
        pm10_test_mask = test_df["pm10"].notna()
        if pm10_train_mask.sum() >= 100 and pm10_test_mask.sum() >= 20:
            pm10_model = _build_regressor(model_type)
            pm10_model.fit(X_train[pm10_train_mask], train_df.loc[pm10_train_mask, "pm10"])
            pm10_preds = pm10_model.predict(X_test[pm10_test_mask])
            pm10_metrics = compute_regression_metrics(
                test_df.loc[pm10_test_mask, "pm10"].values, pm10_preds
            )

        if pm25_metrics:
            metrics["pm25_mae"] = pm25_metrics["mae"]
            metrics["pm25_r2"] = pm25_metrics["r2"]
        if pm10_metrics:
            metrics["pm10_mae"] = pm10_metrics["mae"]
            metrics["pm10_r2"] = pm10_metrics["r2"]

        # Actual vs Predicted comparison sample for evaluation visualization (up to 60 points)
        sample_indices = np.linspace(0, len(test_df) - 1, min(60, len(test_df)), dtype=int)
        X_sample = X_test.iloc[sample_indices]
        lower_sample = lower_model.predict(X_sample)
        upper_sample = upper_model.predict(X_sample)
        sample_actual_vs_pred = [
            {
                "timestamp": str(test_df.iloc[idx]["timestamp"]),
                "actual": round(float(y_test.iloc[idx]), 1),
                "predicted": round(float(preds[idx]), 1),
                "lower": round(float(lower_sample[i]), 1),
                "upper": round(float(upper_sample[i]), 1),
            }
            for i, idx in enumerate(sample_indices)
        ]

        # Prepare artifacts bundle
        version_str = f"v_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}"
        model_filename = f"airguard_aqi_model_{version_str}.joblib"
        model_path = os.path.join(settings.MODELS_DIR, model_filename)

        bundle = {
            "version": version_str,
            "model_type": model_type,
            "target": target_col,
            "feature_columns": FEATURE_COLUMNS,
            "main_model": main_model,
            "lower_model": lower_model,
            "upper_model": upper_model,
            "pm25_model": pm25_model,
            "pm10_model": pm10_model,
            "metrics": metrics,
            "pm25_metrics": pm25_metrics,
            "pm10_metrics": pm10_metrics,
            "feature_importances": feature_importances,
            "residuals_summary": residuals["summary"],
            "residual_histogram": residuals["histogram"],
            "data_quality": data_quality,
            "actual_vs_predicted_sample": sample_actual_vs_pred,
            "trained_at": datetime.utcnow().isoformat(),
        }

        joblib.dump(bundle, model_path)
        print(f"[ML Train] Saved trained model bundle to {model_path}")

        # Update latest model file
        latest_path = os.path.join(settings.MODELS_DIR, "airguard_latest_model.joblib")
        joblib.dump(bundle, latest_path)

        from app.ml.predict import invalidate_model_cache
        invalidate_model_cache()

        # Deactivate previous active models in DB
        db.query(ModelMetadata).update({ModelMetadata.is_active: False})

        # Register metadata in DB
        metadata_entry = ModelMetadata(
            model_name=model_type,
            version=version_str,
            target_variable=target_col,
            trained_at=datetime.utcnow(),
            train_samples=len(train_df),
            test_samples=len(test_df),
            metrics_json=json.dumps(metrics),
            features_json=json.dumps(FEATURE_COLUMNS),
            file_path=model_path,
            is_active=True
        )
        db.add(metadata_entry)
        db.commit()

        return {
            "model_name": model_type,
            "version": version_str,
            "trained_at": datetime.utcnow(),
            "target_variable": target_col,
            "train_samples": len(train_df),
            "test_samples": len(test_df),
            "metrics": metrics,
            "pm25_metrics": pm25_metrics,
            "pm10_metrics": pm10_metrics,
            "features_used": FEATURE_COLUMNS,
            "feature_importances": feature_importances,
            "residuals_summary": residuals["summary"],
            "residual_histogram": residuals["histogram"],
            "data_quality": data_quality,
            "actual_vs_predicted_sample": sample_actual_vs_pred,
            "is_active": True
        }

    finally:
        db.close()

if __name__ == "__main__":
    res = train_and_save_model()
    print("[ML Train Result]:", json.dumps(res["metrics"], indent=2))
