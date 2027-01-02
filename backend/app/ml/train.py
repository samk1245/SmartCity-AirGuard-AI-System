import os
import json
import logging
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
from app.models.models import AirQualityObservation, ModelMetadata
from app.ml.preprocessing import (
    clean_missing_observations,
    create_engineered_features,
    chronological_train_test_split,
    impute_weather_split,
    FEATURE_COLUMNS,
)
from app.ml.evaluate import (
    compute_regression_metrics,
    compute_residual_diagnostics,
    compute_time_series_cv,
    benchmark_regression_models,
)

logger = logging.getLogger("airguard.ml.train")

SUPPORTED_MODEL_TYPES = ("HistGradientBoosting", "RandomForest", "ExtraTrees", "Ridge")
CRITERIA_POLLUTANTS = ("pm25", "pm10", "no2", "so2", "co", "o3")


def _build_regressor(model_type: str):
    if model_type == "RandomForest":
        return RandomForestRegressor(
            n_estimators=80,
            max_depth=14,
            min_samples_split=4,
            n_jobs=-1,
            random_state=42,
        )
    if model_type == "ExtraTrees":
        return ExtraTreesRegressor(
            n_estimators=80,
            max_depth=16,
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


def _train_pollutant_submodel(
    pollutant: str,
    model_type: str,
    train_df: pd.DataFrame,
    test_df: pd.DataFrame,
    X_train: pd.DataFrame,
    X_test: pd.DataFrame,
) -> tuple:
    """Train and evaluate a dedicated sub-model for one criteria pollutant."""
    if pollutant not in train_df.columns or pollutant not in test_df.columns:
        return None, None
    tr_mask = train_df[pollutant].notna()
    te_mask = test_df[pollutant].notna()
    if tr_mask.sum() < 100 or te_mask.sum() < 20:
        return None, None

    # Use fast HistGradientBoosting for secondary pollutant sub-models when RF/ET would be slow on 200k+ rows,
    # while matching the selected regressor for primary particulates and smaller sets.
    sub_algo = model_type if (model_type in ("HistGradientBoosting", "Ridge") or tr_mask.sum() <= 60000) else "HistGradientBoosting"
    sub_model = _build_regressor(sub_algo)
    sub_model.fit(X_train[tr_mask], train_df.loc[tr_mask, pollutant])
    sub_preds = sub_model.predict(X_test[te_mask])
    sub_metrics = compute_regression_metrics(test_df.loc[te_mask, pollutant].values, sub_preds)
    sub_metrics["algorithm"] = sub_algo
    return sub_model, sub_metrics


def train_and_save_model(
    model_type: str = "HistGradientBoosting",
    test_ratio: float = 0.2,
    target_col: str = "aqi",
    run_benchmark: bool = True,
) -> Dict[str, Any]:
    """
    Trains machine learning models for AQI and all six CPCB criteria pollutants
    (PM2.5, PM10, NO2, SO2, CO, O3) using strict chronological validation,
    TimeSeriesSplit CV, and quantile bounds for confidence intervals.
    """
    db: Session = SessionLocal()
    try:
        rows = (
            db.query(
                AirQualityObservation.timestamp,
                AirQualityObservation.station_id,
                AirQualityObservation.aqi,
                AirQualityObservation.pm25,
                AirQualityObservation.pm10,
                AirQualityObservation.no2,
                AirQualityObservation.so2,
                AirQualityObservation.co,
                AirQualityObservation.o3,
                AirQualityObservation.temperature,
                AirQualityObservation.humidity,
                AirQualityObservation.wind_speed,
                AirQualityObservation.rainfall,
            )
            .order_by(AirQualityObservation.timestamp.asc())
            .all()
        )

        if len(rows) < 200:
            raise ValueError(f"Insufficient training observations: found {len(rows)}, required at least 200.")

        raw_df = pd.DataFrame(
            rows,
            columns=[
                "timestamp", "station_id", "aqi", "pm25", "pm10",
                "no2", "so2", "co", "o3", "temperature", "humidity", "wind_speed", "rainfall",
            ],
        )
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

        # 2. Main Selected Model + TimeSeriesSplit CV (train split only)
        if model_type not in SUPPORTED_MODEL_TYPES:
            model_type = "HistGradientBoosting"
        cv_metrics = compute_time_series_cv(lambda: _build_regressor(model_type), X_train, y_train, n_splits=3)

        main_model = _build_regressor(model_type)
        main_model.fit(X_train, y_train)
        preds = main_model.predict(X_test)

        # 3. Quantile Models for 10th-90th Prediction Intervals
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
        if cv_metrics:
            metrics["cv_mae_mean"] = cv_metrics["cv_mae_mean"]
            metrics["cv_mae_std"] = cv_metrics["cv_mae_std"]
            metrics["cv_rmse_mean"] = cv_metrics["cv_rmse_mean"]
            metrics["cv_r2_mean"] = cv_metrics["cv_r2_mean"]

        residuals = compute_residual_diagnostics(y_test.values, preds)
        feature_importances = _compute_feature_importances(main_model, X_test, y_test)

        # 5. Multi-Model Benchmark Comparison on identical chronological split
        model_comparison = (
            benchmark_regression_models(
                SUPPORTED_MODEL_TYPES, _build_regressor, X_train, y_train, X_test, y_test
            )
            if run_benchmark
            else []
        )

        # 6. Dedicated sub-models for ALL 6 CPCB criteria pollutants
        pollutant_models: Dict[str, Any] = {}
        pollutant_metrics: Dict[str, Any] = {}
        for pol in CRITERIA_POLLUTANTS:
            sub_m, sub_met = _train_pollutant_submodel(
                pol, model_type, train_df, test_df, X_train, X_test
            )
            if sub_m is not None and sub_met is not None:
                pollutant_models[pol] = sub_m
                pollutant_metrics[pol] = sub_met
                metrics[f"{pol}_mae"] = sub_met["mae"]
                metrics[f"{pol}_r2"] = sub_met["r2"]

        pm25_model = pollutant_models.get("pm25")
        pm10_model = pollutant_models.get("pm10")
        pm25_metrics = pollutant_metrics.get("pm25")
        pm10_metrics = pollutant_metrics.get("pm10")

        # Feature medians from training split for local perturbation explainability
        feature_baselines = {
            col: float(train_df[col].median()) if col in train_df.columns else 0.0
            for col in FEATURE_COLUMNS
        }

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
            "feature_baselines": feature_baselines,
            "main_model": main_model,
            "lower_model": lower_model,
            "upper_model": upper_model,
            "pm25_model": pm25_model,
            "pm10_model": pm10_model,
            "pollutant_models": pollutant_models,
            "metrics": metrics,
            "cv_metrics": cv_metrics,
            "model_comparison": model_comparison,
            "pm25_metrics": pm25_metrics,
            "pm10_metrics": pm10_metrics,
            "pollutant_metrics": pollutant_metrics,
            "feature_importances": feature_importances,
            "residuals_summary": residuals["summary"],
            "residual_histogram": residuals["histogram"],
            "data_quality": data_quality,
            "actual_vs_predicted_sample": sample_actual_vs_pred,
            "trained_at": datetime.utcnow().isoformat(),
        }

        joblib.dump(bundle, model_path)
        logger.info("Saved trained model bundle to %s", model_path)

        latest_path = os.path.join(settings.MODELS_DIR, "airguard_latest_model.joblib")
        joblib.dump(bundle, latest_path)

        # Persist reproducible evaluation report JSON
        eval_report = {
            "version": version_str,
            "model_name": model_type,
            "trained_at": bundle["trained_at"],
            "train_samples": int(len(train_df)),
            "test_samples": int(len(test_df)),
            "split_boundary_timestamp": str(test_df["timestamp"].min()) if not test_df.empty else None,
            "metrics": metrics,
            "cv_metrics": cv_metrics,
            "model_comparison": model_comparison,
            "pollutant_metrics": pollutant_metrics,
            "residuals_summary": residuals["summary"],
            "feature_importances": feature_importances,
            "data_quality": data_quality,
        }
        report_path = os.path.join(settings.MODELS_DIR, "model_evaluation_report.json")
        with open(report_path, "w", encoding="utf-8") as fh:
            json.dump(eval_report, fh, indent=2)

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
            "cv_metrics": cv_metrics,
            "model_comparison": model_comparison,
            "pm25_metrics": pm25_metrics,
            "pm10_metrics": pm10_metrics,
            "pollutant_metrics": pollutant_metrics,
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
    logging.basicConfig(level=logging.INFO)
    res = train_and_save_model()
    print("[ML Train Result]:", json.dumps(res["metrics"], indent=2))
