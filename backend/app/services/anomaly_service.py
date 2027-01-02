import logging
from datetime import datetime
from typing import Any, Dict, List, Optional
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sqlalchemy.orm import Session

from app.models.models import AirQualityObservation, City, Station

logger = logging.getLogger("airguard.services.anomaly")


def detect_pollution_anomalies(
    db: Session,
    city_name: Optional[str] = None,
    station_id: Optional[int] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    z_threshold: float = 2.5,
    limit: int = 40,
) -> Dict[str, Any]:
    """
    Detects abnormal pollution events and unusual AQI spikes using two complementary methods:
    1. Causal 72-hour rolling Z-score and 1-hour AQI jump detector (per station).
    2. Multivariate Isolation Forest over (AQI, PM2.5, PM10, NO2, Wind Speed, Humidity, Hour).
    """
    query = (
        db.query(
            AirQualityObservation.timestamp,
            AirQualityObservation.station_id,
            Station.name,
            City.name,
            AirQualityObservation.aqi,
            AirQualityObservation.pm25,
            AirQualityObservation.pm10,
            AirQualityObservation.no2,
            AirQualityObservation.wind_speed,
            AirQualityObservation.humidity,
        )
        .join(Station, AirQualityObservation.station_id == Station.id)
        .join(City, Station.city_id == City.id)
    )
    if city_name and city_name != "All":
        query = query.filter(City.name.ilike(f"%{city_name}%"))
    if station_id:
        query = query.filter(AirQualityObservation.station_id == station_id)
    if start_date:
        query = query.filter(AirQualityObservation.timestamp >= start_date)
    if end_date:
        query = query.filter(AirQualityObservation.timestamp <= end_date)

    # Cap to latest 25,000 rows chronologically if city/All spans the full database
    rows = query.order_by(AirQualityObservation.timestamp.desc()).limit(25000).all()
    if not rows:
        return {
            "city": city_name or "All India",
            "station_id": station_id,
            "total_analyzed": 0,
            "anomaly_count": 0,
            "spike_count": 0,
            "multivariate_count": 0,
            "anomaly_rate_percent": 0.0,
            "z_threshold": z_threshold,
            "anomalies": [],
            "timeline": [],
        }

    df = pd.DataFrame(
        list(reversed(rows)),
        columns=[
            "timestamp",
            "station_id",
            "station_name",
            "city_name",
            "aqi",
            "pm25",
            "pm10",
            "no2",
            "wind_speed",
            "humidity",
        ],
    )
    df["timestamp"] = pd.to_datetime(df["timestamp"])
    df = df.sort_values(["station_id", "timestamp"]).reset_index(drop=True)

    # 1. Causal rolling baseline per station (strictly shifted by 1 hour)
    grp = df.groupby("station_id", sort=False)
    df["baseline_aqi"] = grp["aqi"].transform(
        lambda s: s.shift(1).rolling(window=72, min_periods=24).mean()
    )
    df["baseline_std"] = grp["aqi"].transform(
        lambda s: s.shift(1).rolling(window=72, min_periods=24).std()
    )
    df["hourly_delta"] = grp["aqi"].diff()

    safe_std = df["baseline_std"].clip(lower=12.0)
    df["z_score"] = (df["aqi"] - df["baseline_aqi"]) / safe_std

    df["is_spike"] = (df["z_score"] >= z_threshold) | (df["hourly_delta"] >= 55.0)
    df["is_drop_anomaly"] = df["z_score"] <= -max(2.8, z_threshold + 0.3)

    # 2. Multivariate Isolation Forest across pollutant & weather features
    df["is_iforest"] = False
    df["iforest_score"] = 0.0
    hour = df["timestamp"].dt.hour
    df["hour_sin"] = np.sin(2 * np.pi * hour / 24.0)
    df["hour_cos"] = np.cos(2 * np.pi * hour / 24.0)

    feature_cols = ["aqi", "pm25", "pm10", "no2", "wind_speed", "humidity", "hour_sin", "hour_cos"]
    feature_df = df[feature_cols].copy()
    for c in ["pm25", "pm10", "no2", "wind_speed", "humidity"]:
        med = feature_df[c].median()
        feature_df[c] = feature_df[c].fillna(0.0 if pd.isna(med) else float(med))

    valid_mask = feature_df.notna().all(axis=1)
    if valid_mask.sum() >= 60:
        iso_input = feature_df.loc[valid_mask]
        iso = IsolationForest(
            n_estimators=100,
            contamination=0.02,
            random_state=42,
            n_jobs=-1,
        )
        preds = iso.fit_predict(iso_input)
        scores = -iso.decision_function(iso_input)
        df.loc[valid_mask, "is_iforest"] = preds == -1
        df.loc[valid_mask, "iforest_score"] = np.round(scores, 3)

    df["is_anomaly"] = df["is_spike"] | df["is_iforest"] | df["is_drop_anomaly"]
    anom_df = df[df["is_anomaly"]].copy()

    anomalies: List[Dict[str, Any]] = []
    # Rank by combined severity: z_score + hourly_delta/30 + iforest_score*2
    anom_df["rank_score"] = (
        anom_df["z_score"].fillna(0.0).abs()
        + anom_df["hourly_delta"].fillna(0.0).abs() / 30.0
        + anom_df["iforest_score"].fillna(0.0) * 3.0
    )
    anom_df = anom_df.sort_values("rank_score", ascending=False).head(limit)

    for _, row in anom_df.iterrows():
        z_val = float(row["z_score"]) if pd.notnull(row["z_score"]) else 0.0
        delta_val = float(row["hourly_delta"]) if pd.notnull(row["hourly_delta"]) else 0.0
        base_val = float(row["baseline_aqi"]) if pd.notnull(row["baseline_aqi"]) else float(row["aqi"])
        aqi_val = float(row["aqi"])
        wind_val = float(row["wind_speed"]) if pd.notnull(row["wind_speed"]) else None

        reasons = []
        if row["is_spike"]:
            if delta_val >= 55.0:
                anom_type = "Rapid Hourly Surge"
                reasons.append(f"AQI surged by +{delta_val:.0f} points in 1 hour")
            else:
                anom_type = "Statistical AQI Spike"
                reasons.append(f"{z_val:.1f}σ above causal 72h rolling baseline ({base_val:.0f})")
        elif row["is_drop_anomaly"]:
            anom_type = "Abrupt Dispersion Drop"
            reasons.append(f"{abs(z_val):.1f}σ below 72h baseline ({base_val:.0f})")
        else:
            anom_type = "Multivariate Regime Anomaly"
            if wind_val is not None and wind_val >= 11.0 and aqi_val >= 180.0:
                reasons.append(f"Elevated AQI ({aqi_val:.0f}) persisted despite strong wind ({wind_val:.1f} km/h)")
            else:
                reasons.append("Unusual multi-pollutant & meteorological combination flagged by Isolation Forest")

        severity = (
            "Critical" if (aqi_val >= 350 or abs(z_val) >= 4.0 or abs(delta_val) >= 90)
            else "High" if (aqi_val >= 220 or abs(z_val) >= 3.2 or abs(delta_val) >= 65)
            else "Moderate"
        )

        anomalies.append({
            "timestamp": row["timestamp"].isoformat(),
            "station_id": int(row["station_id"]),
            "station_name": row["station_name"],
            "city_name": row["city_name"],
            "aqi": round(aqi_val, 1),
            "baseline_aqi": round(base_val, 1),
            "z_score": round(z_val, 2),
            "hourly_delta": round(delta_val, 1),
            "pm25": round(float(row["pm25"]), 1) if pd.notnull(row["pm25"]) else None,
            "pm10": round(float(row["pm10"]), 1) if pd.notnull(row["pm10"]) else None,
            "no2": round(float(row["no2"]), 1) if pd.notnull(row["no2"]) else None,
            "wind_speed": round(wind_val, 1) if wind_val is not None else None,
            "anomaly_type": anom_type,
            "severity": severity,
            "reason": "; ".join(reasons),
        })

    # Recent daily timeline showing total observations vs anomaly counts
    df["day"] = df["timestamp"].dt.strftime("%Y-%m-%d")
    daily = (
        df.groupby("day")
        .agg(
            avg_aqi=("aqi", "mean"),
            max_aqi=("aqi", "max"),
            anomalies=("is_anomaly", "sum"),
        )
        .reset_index()
        .tail(45)
    )
    timeline = [
        {
            "date": r["day"],
            "avg_aqi": round(float(r["avg_aqi"]), 1),
            "max_aqi": round(float(r["max_aqi"]), 1),
            "anomalies": int(r["anomalies"]),
        }
        for _, r in daily.iterrows()
    ]

    total_analyzed = int(len(df))
    total_anoms = int(df["is_anomaly"].sum())
    return {
        "city": city_name or "All India",
        "station_id": station_id,
        "total_analyzed": total_analyzed,
        "anomaly_count": total_anoms,
        "spike_count": int(df["is_spike"].sum()),
        "multivariate_count": int(df["is_iforest"].sum()),
        "anomaly_rate_percent": round((total_anoms / total_analyzed) * 100.0, 2) if total_analyzed else 0.0,
        "z_threshold": z_threshold,
        "anomalies": anomalies,
        "timeline": timeline,
    }
