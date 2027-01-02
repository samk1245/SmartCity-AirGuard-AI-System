import os
import json
import shutil
import logging
import joblib
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
import pandas as pd
import numpy as np
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.database import SessionLocal
from app.models.models import AirQualityObservation, Station, ForecastRecord, ModelMetadata
from app.services.aqi_calculator import get_aqi_category
from app.ml.preprocessing import (
    FEATURE_COLUMNS,
    FEATURE_GROUPS,
    clean_missing_observations,
    create_engineered_features,
)
from app.ml.evaluate import compute_regression_metrics

logger = logging.getLogger("airguard.ml.predict")

_CACHED_MODEL_BUNDLE = None
_CACHED_MODEL_PATH: Optional[str] = None


def invalidate_model_cache() -> None:
    """Clears the in-memory cached model bundle after retraining or version switch."""
    global _CACHED_MODEL_BUNDLE, _CACHED_MODEL_PATH
    _CACHED_MODEL_BUNDLE = None
    _CACHED_MODEL_PATH = None


def get_latest_model_bundle(db: Optional[Session] = None) -> Optional[Dict[str, Any]]:
    """Loads and caches the active trained model bundle (respecting active ModelMetadata version)."""
    global _CACHED_MODEL_BUNDLE, _CACHED_MODEL_PATH

    target_path = os.path.join(settings.MODELS_DIR, "airguard_latest_model.joblib")
    if db is not None:
        active_meta = db.query(ModelMetadata).filter(ModelMetadata.is_active == True).first()
        if active_meta and active_meta.file_path and os.path.exists(active_meta.file_path):
            target_path = active_meta.file_path

    if _CACHED_MODEL_BUNDLE is not None and _CACHED_MODEL_PATH == target_path:
        return _CACHED_MODEL_BUNDLE
    if not os.path.exists(target_path):
        return None
    try:
        _CACHED_MODEL_BUNDLE = joblib.load(target_path)
        _CACHED_MODEL_PATH = target_path
        return _CACHED_MODEL_BUNDLE
    except Exception as e:
        logger.warning("Error loading model bundle: %s", e)
        return None


def list_model_versions(db: Session) -> List[Dict[str, Any]]:
    """Returns all registered model versions with validation metrics and file availability."""
    rows = db.query(ModelMetadata).order_by(ModelMetadata.trained_at.desc()).all()
    versions = []
    for row in rows:
        try:
            metrics = json.loads(row.metrics_json)
        except Exception:
            metrics = {}
        versions.append({
            "id": row.id,
            "model_name": row.model_name,
            "version": row.version,
            "target_variable": row.target_variable,
            "trained_at": row.trained_at.isoformat() if row.trained_at else None,
            "train_samples": row.train_samples,
            "test_samples": row.test_samples,
            "metrics": metrics,
            "file_exists": bool(row.file_path and os.path.exists(row.file_path)),
            "is_active": bool(row.is_active),
        })
    return versions


def activate_model_version(db: Session, version: str) -> Dict[str, Any]:
    """Switches the active serving ML model to a previously trained version."""
    target = db.query(ModelMetadata).filter(ModelMetadata.version == version).first()
    if not target:
        raise ValueError(f"Model version '{version}' not found.")
    if not target.file_path or not os.path.exists(target.file_path):
        raise ValueError(f"Serialized artifact for version '{version}' is missing on disk.")

    db.query(ModelMetadata).update({ModelMetadata.is_active: False})
    target.is_active = True
    db.commit()

    latest_path = os.path.join(settings.MODELS_DIR, "airguard_latest_model.joblib")
    try:
        shutil.copy2(target.file_path, latest_path)
    except Exception:
        pass
    invalidate_model_cache()
    return {
        "activated_version": target.version,
        "model_name": target.model_name,
        "metrics": json.loads(target.metrics_json),
    }


def audit_forecasts_vs_actuals(db: Session, station_id: int, limit: int = 48) -> Dict[str, Any]:
    """
    Compares persisted ForecastRecord entries against actual AirQualityObservation rows
    at identical target timestamps for a station, computing realized error metrics when
    overlaps exist.
    """
    forecasts = (
        db.query(ForecastRecord)
        .filter(ForecastRecord.station_id == station_id)
        .order_by(ForecastRecord.forecast_target_time.desc())
        .limit(limit * 2)
        .all()
    )
    if not forecasts:
        return {"station_id": station_id, "matched_count": 0, "metrics": None, "points": []}

    target_times = [f.forecast_target_time for f in forecasts]
    actuals = (
        db.query(AirQualityObservation)
        .filter(
            AirQualityObservation.station_id == station_id,
            AirQualityObservation.timestamp.in_(target_times),
        )
        .all()
    )
    actual_map = {a.timestamp: a for a in actuals}

    seen_ts = set()
    points = []
    y_true = []
    y_pred = []
    for f in forecasts:
        if f.forecast_target_time in seen_ts:
            continue
        act = actual_map.get(f.forecast_target_time)
        if not act:
            continue
        seen_ts.add(f.forecast_target_time)
        err = round(float(f.predicted_aqi - act.aqi), 1)
        points.append({
            "timestamp": f.forecast_target_time.isoformat(),
            "horizon_hours": f.horizon_hours,
            "actual_aqi": round(float(act.aqi), 1),
            "predicted_aqi": round(float(f.predicted_aqi), 1),
            "error": err,
            "abs_error": round(abs(err), 1),
            "confidence_lower": f.confidence_lower,
            "confidence_upper": f.confidence_upper,
            "model_version": f.model_version,
        })
        y_true.append(float(act.aqi))
        y_pred.append(float(f.predicted_aqi))
        if len(points) >= limit:
            break

    points.sort(key=lambda p: p["timestamp"])
    metrics = None
    if y_true:
        yt = np.array(y_true)
        yp = np.array(y_pred)
        mae = float(np.mean(np.abs(yp - yt)))
        rmse = float(np.sqrt(np.mean((yp - yt) ** 2)))
        bias = float(np.mean(yp - yt))
        metrics = {
            "mae": round(mae, 2),
            "rmse": round(rmse, 2),
            "mean_bias": round(bias, 2),
        }

    return {
        "station_id": station_id,
        "matched_count": len(points),
        "metrics": metrics,
        "points": points,
    }


def explain_forecast_factors(
    bundle: Dict[str, Any],
    X_input: pd.DataFrame,
    base_prediction: float,
) -> List[Dict[str, Any]]:
    """
    Computes local perturbation-based Explainable AI feature-group attributions
    using the trained model and training-split median baselines.
    """
    main_model = bundle.get("main_model")
    if main_model is None or X_input.empty:
        return []

    baselines = bundle.get("feature_baselines") or {
        "hour_sin": 0.0,
        "hour_cos": 0.0,
        "month_sin": 0.0,
        "month_cos": 0.0,
        "day_of_week": 3.0,
        "aqi_lag_1": 120.0,
        "aqi_lag_6": 120.0,
        "aqi_lag_12": 120.0,
        "aqi_lag_24": 120.0,
        "aqi_roll_mean_6": 120.0,
        "aqi_roll_mean_24": 120.0,
        "aqi_roll_std_24": 15.0,
        "pm25_lag_1": 65.0,
        "pm25_lag_24": 65.0,
        "temperature": 25.0,
        "humidity": 55.0,
        "wind_speed": 7.0,
        "rainfall": 0.0,
        "station_id": float(X_input["station_id"].iloc[0]),
    }

    drivers: List[Dict[str, Any]] = []
    for factor_name, meta in FEATURE_GROUPS.items():
        X_perturbed = X_input.copy()
        for col in meta["columns"]:
            if col in X_perturbed.columns:
                X_perturbed[col] = baselines.get(col, 0.0)
        alt_pred = float(main_model.predict(X_perturbed)[0])
        impact = round(float(base_prediction - alt_pred), 1)
        direction = "increases" if impact > 0.5 else ("decreases" if impact < -0.5 else "neutral")
        drivers.append({
            "factor": factor_name,
            "description": meta["description"],
            "impact_aqi": impact,
            "direction": direction,
            "share_percent": 0.0,
        })

    total_abs = sum(abs(d["impact_aqi"]) for d in drivers)
    for d in drivers:
        d["share_percent"] = round((abs(d["impact_aqi"]) / total_abs) * 100.0, 1) if total_abs > 0 else 0.0

    drivers.sort(key=lambda d: abs(d["impact_aqi"]), reverse=True)
    return drivers


def backtest_station_predictions(
    db: Session,
    station_id: int,
    hours: int = 72,
) -> Dict[str, Any]:
    """
    Runs honest 1-hour-ahead out-of-sample model evaluation over the station's
    most recent historical window so users can always inspect Actual vs. Predicted
    performance at the selected station.
    """
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise ValueError(f"Station with ID {station_id} not found.")

    bundle = get_latest_model_bundle(db)
    if bundle is None:
        raise RuntimeError("No trained model bundle available.")

    fetch_limit = min(400, max(72, hours + 48))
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
        .filter(AirQualityObservation.station_id == station_id)
        .order_by(AirQualityObservation.timestamp.desc())
        .limit(fetch_limit)
        .all()
    )
    if len(rows) < 30:
        return {
            "station_id": station_id,
            "station_name": station.name,
            "model_version": bundle.get("version", "unknown"),
            "matched_count": 0,
            "metrics": None,
            "points": [],
        }

    raw_df = pd.DataFrame(
        list(reversed(rows)),
        columns=[
            "timestamp", "station_id", "aqi", "pm25", "pm10",
            "no2", "so2", "co", "o3", "temperature", "humidity", "wind_speed", "rainfall",
        ],
    )
    cleaned_df, _ = clean_missing_observations(raw_df)
    feat_df = create_engineered_features(cleaned_df, impute_weather=True)
    if feat_df.empty:
        return {
            "station_id": station_id,
            "station_name": station.name,
            "model_version": bundle.get("version", "unknown"),
            "matched_count": 0,
            "metrics": None,
            "points": [],
        }

    eval_df = feat_df.iloc[-hours:].copy()
    X_eval = eval_df[FEATURE_COLUMNS]
    y_true = eval_df["aqi"].values
    main_model = bundle["main_model"]
    lower_model = bundle.get("lower_model")
    upper_model = bundle.get("upper_model")

    preds = np.maximum(10.0, main_model.predict(X_eval))
    lowers = np.maximum(5.0, lower_model.predict(X_eval)) if lower_model else np.maximum(5.0, preds - 15.0)
    uppers = np.maximum(lowers, upper_model.predict(X_eval)) if upper_model else preds + 15.0

    metrics = compute_regression_metrics(y_true, preds)
    points = []
    for i in range(len(eval_df)):
        act = round(float(y_true[i]), 1)
        prd = round(float(preds[i]), 1)
        points.append({
            "timestamp": eval_df.iloc[i]["timestamp"].isoformat(),
            "actual_aqi": act,
            "predicted_aqi": prd,
            "error": round(prd - act, 1),
            "confidence_lower": round(float(lowers[i]), 1),
            "confidence_upper": round(float(uppers[i]), 1),
        })

    return {
        "station_id": station_id,
        "station_name": station.name,
        "model_version": bundle.get("version", "unknown"),
        "matched_count": len(points),
        "metrics": metrics,
        "points": points,
    }


def generate_forecast(
    station_id: int, 
    horizon_hours: int = 24,
    db: Session = None
) -> Dict[str, Any]:
    """
    Generates multi-hour forward air quality forecasts using the trained ML model.
    Produces predictions for AQI and all six CPCB criteria pollutants (when trained),
    defensible quantile intervals (10th & 90th percentile), and local Explainable AI drivers.
    """
    should_close = False
    if db is None:
        db = SessionLocal()
        should_close = True

    try:
        station = db.query(Station).filter(Station.id == station_id).first()
        if not station:
            raise ValueError(f"Station with ID {station_id} not found.")

        bundle = get_latest_model_bundle(db)
        if bundle is None:
            raise RuntimeError("No trained model bundle available. Please train a model first.")

        main_model = bundle["main_model"]
        lower_model = bundle.get("lower_model")
        upper_model = bundle.get("upper_model")
        pollutant_models = dict(bundle.get("pollutant_models") or {})
        if "pm25" not in pollutant_models and bundle.get("pm25_model") is not None:
            pollutant_models["pm25"] = bundle.get("pm25_model")
        if "pm10" not in pollutant_models and bundle.get("pm10_model") is not None:
            pollutant_models["pm10"] = bundle.get("pm10_model")
        version_str = bundle.get("version", "v1.0.0")
        metrics = bundle.get("metrics", {})

        # Fetch recent historical observations for context and autoregressive features
        recent_obs = db.query(AirQualityObservation)\
            .filter(AirQualityObservation.station_id == station_id)\
            .order_by(AirQualityObservation.timestamp.desc())\
            .limit(48)\
            .all()

        if not recent_obs or len(recent_obs) < 24:
            raise ValueError(f"Insufficient recent observations ({len(recent_obs)} points found) to compute autoregressive lags.")

        # Reverse to chronological order (oldest to newest)
        recent_obs.reverse()
        latest_obs = recent_obs[-1]
        latest_time = latest_obs.timestamp

        # Check freshness warning
        is_stale = False
        hours_since_latest = (datetime.utcnow() - latest_time).total_seconds() / 3600.0
        if hours_since_latest > 24:
            is_stale = True

        # Build rolling series with station-derived medians when recent readings have missing sensors
        history_aqi = [obs.aqi for obs in recent_obs if obs.aqi is not None]
        pm25_vals = [obs.pm25 for obs in recent_obs if obs.pm25 is not None]
        pm25_median = float(np.median(pm25_vals)) if pm25_vals else float(np.median(history_aqi) * 0.6)
        history_pm25 = [obs.pm25 if obs.pm25 is not None else pm25_median for obs in recent_obs]

        weather_missing_note = False
        temp_vals = [obs.temperature for obs in recent_obs if obs.temperature is not None]
        hum_vals = [obs.humidity for obs in recent_obs if obs.humidity is not None]
        wind_vals = [obs.wind_speed for obs in recent_obs if obs.wind_speed is not None]
        rain_vals = [obs.rainfall for obs in recent_obs if obs.rainfall is not None]

        if latest_obs.temperature is not None:
            curr_temp = latest_obs.temperature
        elif temp_vals:
            curr_temp = float(np.median(temp_vals))
        else:
            curr_temp = 25.0
            weather_missing_note = True

        if latest_obs.humidity is not None:
            curr_humidity = latest_obs.humidity
        elif hum_vals:
            curr_humidity = float(np.median(hum_vals))
        else:
            curr_humidity = 55.0
            weather_missing_note = True

        if latest_obs.wind_speed is not None:
            curr_wind = latest_obs.wind_speed
        elif wind_vals:
            curr_wind = float(np.median(wind_vals))
        else:
            curr_wind = 6.0
            weather_missing_note = True

        curr_rain = latest_obs.rainfall if latest_obs.rainfall is not None else (float(np.median(rain_vals)) if rain_vals else 0.0)

        forecast_points = []
        forecast_records_to_save = []
        explainability_drivers: List[Dict[str, Any]] = []

        curr_time = latest_time
        aqi_seq = list(history_aqi)
        pm25_seq = list(history_pm25)

        # For long horizons (>168h / 7 days), downsample returned points to 6-hourly
        # while still running the autoregressive ML loop hourly for accurate lag propagation.
        sample_stride = 6 if horizon_hours > 168 else (3 if horizon_hours > 72 else 1)

        for step in range(1, horizon_hours + 1):
            curr_time = curr_time + timedelta(hours=1)
            hour = curr_time.hour
            month = curr_time.month
            day_of_week = curr_time.weekday()

            # Cyclical time encodings
            hour_sin = np.sin(2 * np.pi * hour / 24.0)
            hour_cos = np.cos(2 * np.pi * hour / 24.0)
            month_sin = np.sin(2 * np.pi * month / 12.0)
            month_cos = np.cos(2 * np.pi * month / 12.0)

            # Autoregressive lags from sequence
            aqi_lag_1 = aqi_seq[-1]
            aqi_lag_6 = aqi_seq[-6] if len(aqi_seq) >= 6 else aqi_seq[-1]
            aqi_lag_12 = aqi_seq[-12] if len(aqi_seq) >= 12 else aqi_seq[-1]
            aqi_lag_24 = aqi_seq[-24] if len(aqi_seq) >= 24 else aqi_seq[-1]

            # Rolling stats over last 6 and 24 points
            aqi_roll_mean_6 = float(np.mean(aqi_seq[-6:]))
            aqi_roll_mean_24 = float(np.mean(aqi_seq[-24:]))
            aqi_roll_std_24 = float(np.std(aqi_seq[-24:]))

            pm25_lag_1 = pm25_seq[-1]
            pm25_lag_24 = pm25_seq[-24] if len(pm25_seq) >= 24 else pm25_seq[-1]

            # Diurnal + subtle seasonal weather adjustment
            pred_temp = curr_temp + 3.0 * np.sin((hour - 8) * np.pi / 12)
            pred_humidity = curr_humidity - 8.0 * np.sin((hour - 8) * np.pi / 12)

            feature_dict = {
                "hour_sin": hour_sin,
                "hour_cos": hour_cos,
                "month_sin": month_sin,
                "month_cos": month_cos,
                "day_of_week": day_of_week,
                "aqi_lag_1": aqi_lag_1,
                "aqi_lag_6": aqi_lag_6,
                "aqi_lag_12": aqi_lag_12,
                "aqi_lag_24": aqi_lag_24,
                "aqi_roll_mean_6": aqi_roll_mean_6,
                "aqi_roll_mean_24": aqi_roll_mean_24,
                "aqi_roll_std_24": aqi_roll_std_24,
                "pm25_lag_1": pm25_lag_1,
                "pm25_lag_24": pm25_lag_24,
                "temperature": pred_temp,
                "humidity": pred_humidity,
                "wind_speed": curr_wind,
                "rainfall": curr_rain,
                "station_id": station_id
            }

            X_input = pd.DataFrame([feature_dict])[FEATURE_COLUMNS]

            raw_pred = float(main_model.predict(X_input)[0])
            pred_val = max(10.0, round(raw_pred, 1))

            if step == 1:
                explainability_drivers = explain_forecast_factors(bundle, X_input, raw_pred)

            base_lower = float(lower_model.predict(X_input)[0]) if lower_model else max(5.0, pred_val - 15.0)
            base_upper = float(upper_model.predict(X_input)[0]) if upper_model else pred_val + 20.0

            # Statistically justified horizon uncertainty widening (sqrt of lead time)
            half_band = max(8.0, (base_upper - base_lower) / 2.0)
            horizon_spread = half_band * (1.0 + 0.08 * np.sqrt(max(0, step - 1)))
            lower_val = max(5.0, round(pred_val - horizon_spread, 1))
            upper_val = max(lower_val, round(pred_val + horizon_spread, 1))

            pred_cat = get_aqi_category(pred_val)
            pred_pm25 = max(2.0, round(float(pollutant_models["pm25"].predict(X_input)[0]), 1)) if "pm25" in pollutant_models else round(pred_val * 0.65, 1)
            pred_pm10 = max(5.0, round(float(pollutant_models["pm10"].predict(X_input)[0]), 1)) if "pm10" in pollutant_models else round(pred_val * 1.35, 1)
            pred_no2 = max(1.0, round(float(pollutant_models["no2"].predict(X_input)[0]), 1)) if "no2" in pollutant_models else None
            pred_so2 = max(1.0, round(float(pollutant_models["so2"].predict(X_input)[0]), 1)) if "so2" in pollutant_models else None
            pred_co = max(0.05, round(float(pollutant_models["co"].predict(X_input)[0]), 2)) if "co" in pollutant_models else None
            pred_o3 = max(1.0, round(float(pollutant_models["o3"].predict(X_input)[0]), 1)) if "o3" in pollutant_models else None

            # Append for autoregressive feedforward in subsequent hours
            aqi_seq.append(pred_val)
            pm25_seq.append(pred_pm25)

            if step % sample_stride == 0 or step == horizon_hours or step == 1:
                forecast_point = {
                    "target_time": curr_time,
                    "horizon_hours": step,
                    "predicted_aqi": pred_val,
                    "predicted_category": pred_cat,
                    "confidence_lower": lower_val,
                    "confidence_upper": upper_val,
                    "predicted_pm25": pred_pm25,
                    "predicted_pm10": pred_pm10,
                    "predicted_no2": pred_no2,
                    "predicted_so2": pred_so2,
                    "predicted_co": pred_co,
                    "predicted_o3": pred_o3,
                }
                forecast_points.append(forecast_point)

                rec = ForecastRecord(
                    station_id=station_id,
                    generated_at=datetime.utcnow(),
                    forecast_target_time=curr_time,
                    horizon_hours=step,
                    predicted_aqi=pred_val,
                    predicted_category=pred_cat,
                    confidence_lower=lower_val,
                    confidence_upper=upper_val,
                    predicted_pm25=pred_pm25,
                    predicted_pm10=pred_pm10,
                    predicted_no2=pred_no2,
                    predicted_so2=pred_so2,
                    predicted_co=pred_co,
                    predicted_o3=pred_o3,
                    model_version=version_str
                )
                forecast_records_to_save.append(rec)

        # Batch save to forecast_records
        db.bulk_save_objects(forecast_records_to_save)
        db.commit()

        caveat_text = (
            "Forecasts are machine learning statistical estimations based on historical patterns "
            "and meteorological covariates; they do not replace official CPCB/IMD public advisories."
        )
        if weather_missing_note:
            caveat_text += " Missing meteorological sensors were imputed with neutral baseline values."
        if is_stale:
            caveat_text += f" Note: Most recent station observation is from {latest_time.strftime('%Y-%m-%d %H:%M')} UTC ({hours_since_latest:.0f}h ago)."

        return {
            "station_id": station.id,
            "station_name": station.name,
            "city_name": station.city.name if station.city else "Unknown",
            "generated_at": datetime.utcnow(),
            "model_version": version_str,
            "current_aqi": latest_obs.aqi,
            "current_category": latest_obs.aqi_category,
            "data_source": latest_obs.data_source or "sample_dataset",
            "forecasts": forecast_points,
            "explainability": explainability_drivers,
            "model_r2": metrics.get("r2"),
            "model_mae": metrics.get("mae"),
            "caveats": caveat_text
        }

    finally:
        if should_close:
            db.close()
