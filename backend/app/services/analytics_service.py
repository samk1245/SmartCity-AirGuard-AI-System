from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
import pandas as pd
import numpy as np
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.core.cache import api_cache
from app.models.models import AirQualityObservation, Station, City

def get_historical_analytics(
    db: Session,
    station_id: Optional[int] = None,
    city_name: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    aggregation: str = "daily" # hourly, daily, weekly, monthly
) -> Dict[str, Any]:
    """
    Computes aggregated historical trends, pollutant summary statistics,
    correlation matrices, weather scatter samples, and high pollution peaks.
    """
    if start_date and end_date and start_date > end_date:
        raise ValueError("start_date must be earlier than or equal to end_date.")

    cache_key = (
        f"hist_analytics:{station_id or 'all'}:{city_name or 'all'}:"
        f"{start_date.isoformat() if start_date else 'none'}:"
        f"{end_date.isoformat() if end_date else 'none'}:{aggregation}"
    )
    cached = api_cache.get(cache_key)
    if cached is not None:
        return cached

    query = db.query(
        AirQualityObservation.timestamp,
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
        AirQualityObservation.data_source,
    ).join(Station)
    if city_name:
        query = query.join(City).filter(City.name.ilike(f"%{city_name}%"))
    if station_id:
        query = query.filter(AirQualityObservation.station_id == station_id)
    if start_date:
        query = query.filter(AirQualityObservation.timestamp >= start_date)
    if end_date:
        query = query.filter(AirQualityObservation.timestamp <= end_date)

    query = query.order_by(AirQualityObservation.timestamp.asc())
    records = query.all()

    if not records:
        empty_res = {
            "city": city_name,
            "station": str(station_id) if station_id else None,
            "total_records": 0,
            "start_time": None,
            "end_time": None,
            "summary_statistics": {},
            "trend_data": [],
            "correlations": None,
            "seasonal_highs": [],
            "data_sources": {},
            "compliance_summary": None,
            "trend_summary": None,
            "weather_scatter": [],
        }
        api_cache.set(cache_key, empty_res, ttl=15.0)
        return empty_res

    df = pd.DataFrame(
        records,
        columns=[
            "timestamp", "aqi", "pm25", "pm10", "no2", "so2", "co", "o3",
            "temperature", "humidity", "wind_speed", "rainfall", "data_source",
        ],
    )
    src_counts = df["data_source"].fillna("unknown").value_counts().to_dict()
    data_sources: Dict[str, int] = {str(k): int(v) for k, v in src_counts.items()}

    # 1. Summary Statistics for numerical variables
    pollutants = ["aqi", "pm25", "pm10", "no2", "so2", "co", "o3", "temperature", "humidity"]
    summary_stats = {}
    for p in pollutants:
        if p in df.columns:
            s = df[p].dropna()
            if not s.empty:
                summary_stats[p] = {
                    "mean": round(float(s.mean()), 1),
                    "min": round(float(s.min()), 1),
                    "max": round(float(s.max()), 1),
                    "std": round(float(s.std()), 1),
                    "median": round(float(s.median()), 1),
                }

    # 2. Time-series aggregation (daily, weekly, monthly)
    df["dt"] = pd.to_datetime(df["timestamp"])
    if aggregation == "weekly":
        df["period"] = df["dt"].dt.strftime("%Y-W%U")
    elif aggregation == "monthly":
        df["period"] = df["dt"].dt.strftime("%Y-%m")
    elif aggregation == "hourly":
        df["period"] = df["dt"].dt.strftime("%Y-%m-%d %H:00")
    else: # daily
        df["period"] = df["dt"].dt.strftime("%Y-%m-%d")

    agg_df = df.groupby("period").agg(
        avg_aqi=("aqi", "mean"),
        min_aqi=("aqi", "min"),
        max_aqi=("aqi", "max"),
        avg_pm25=("pm25", "mean"),
        avg_pm10=("pm10", "mean"),
        avg_no2=("no2", "mean"),
        avg_so2=("so2", "mean"),
        avg_co=("co", "mean"),
        avg_o3=("o3", "mean"),
        avg_wind=("wind_speed", "mean"),
        sample_count=("aqi", "count")
    ).reset_index()

    trend_data = [
        {
            "period": row["period"],
            "avg_aqi": round(float(row["avg_aqi"]), 1),
            "min_aqi": round(float(row["min_aqi"]), 1),
            "max_aqi": round(float(row["max_aqi"]), 1),
            "avg_pm25": round(float(row["avg_pm25"]), 1) if pd.notnull(row["avg_pm25"]) else None,
            "avg_pm10": round(float(row["avg_pm10"]), 1) if pd.notnull(row["avg_pm10"]) else None,
            "avg_no2": round(float(row["avg_no2"]), 1) if pd.notnull(row["avg_no2"]) else None,
            "avg_so2": round(float(row["avg_so2"]), 1) if pd.notnull(row["avg_so2"]) else None,
            "avg_co": round(float(row["avg_co"]), 2) if pd.notnull(row["avg_co"]) else None,
            "avg_o3": round(float(row["avg_o3"]), 1) if pd.notnull(row["avg_o3"]) else None,
            "avg_wind": round(float(row["avg_wind"]), 1) if pd.notnull(row["avg_wind"]) else None,
            "sample_count": int(row["sample_count"]),
        }
        for _, row in agg_df.iterrows()
    ]

    # 3. Correlation Matrix across pollutants and weather
    corr_cols = [c for c in ["aqi", "pm25", "pm10", "no2", "so2", "co", "o3", "temperature", "humidity", "wind_speed"] if c in df.columns]
    corr_df = df[corr_cols].dropna().corr()
    corr_matrix = {}
    for col in corr_cols:
        corr_matrix[col] = {}
        for row_col in corr_cols:
            val = corr_df.loc[col, row_col] if (col in corr_df.index and row_col in corr_df.columns) else 0.0
            corr_matrix[col][row_col] = round(float(val), 2) if pd.notnull(val) else 0.0

    # 4. Identify high pollution episodes (AQI >= 250) safely handling NaN
    high_episodes = df[df["aqi"] >= 250].sort_values(by="aqi", ascending=False).head(10)
    seasonal_highs = [
        {
            "timestamp": str(row["timestamp"]),
            "aqi": round(float(row["aqi"]), 1),
            "pm25": round(float(row["pm25"]), 1) if pd.notnull(row["pm25"]) else None,
            "pm10": round(float(row["pm10"]), 1) if pd.notnull(row["pm10"]) else None,
            "dominant": "PM2.5" if (pd.notnull(row["pm25"]) and row["pm25"] > 100) else "PM10"
        }
        for _, row in high_episodes.iterrows()
    ]

    # 5. Real compliance & trend direction summaries computed on daily aggregates
    daily_df = df.copy()
    daily_df["day"] = daily_df["dt"].dt.strftime("%Y-%m-%d")
    day_agg = daily_df.groupby("day").agg(
        aqi=("aqi", "mean"),
        pm25=("pm25", "mean"),
        pm10=("pm10", "mean"),
    ).reset_index()
    total_days = int(len(day_agg))
    clean_days = int((day_agg["aqi"] <= 100).sum()) if total_days else 0
    pm25_exceed_days = int((day_agg["pm25"].dropna() > 60).sum())
    pm10_exceed_days = int((day_agg["pm10"].dropna() > 100).sum())
    compliance_summary = {
        "total_days": total_days,
        "clean_air_days": clean_days,
        "clean_air_percent": round((clean_days / total_days) * 100, 1) if total_days else 0.0,
        "pm25_exceed_days": pm25_exceed_days,
        "pm10_exceed_days": pm10_exceed_days,
        "pm25_ceiling": 60.0,
        "pm10_ceiling": 100.0,
    }

    trend_summary = None
    if len(trend_data) >= 2:
        mid = len(trend_data) // 2
        first_half = [p["avg_aqi"] for p in trend_data[:mid]]
        second_half = [p["avg_aqi"] for p in trend_data[mid:]]
        first_mean = float(np.mean(first_half)) if first_half else 0.0
        second_mean = float(np.mean(second_half)) if second_half else 0.0
        pct_change = ((second_mean - first_mean) / first_mean) * 100 if first_mean > 0 else 0.0
        direction = "improving" if pct_change <= -3.0 else ("worsening" if pct_change >= 3.0 else "stable")
        peak_pt = max(trend_data, key=lambda p: p["avg_aqi"])
        cleanest_pt = min(trend_data, key=lambda p: p["avg_aqi"])
        trend_summary = {
            "direction": direction,
            "change_percent": round(pct_change, 1),
            "first_half_avg_aqi": round(first_mean, 1),
            "second_half_avg_aqi": round(second_mean, 1),
            "peak_period": peak_pt["period"],
            "peak_avg_aqi": peak_pt["avg_aqi"],
            "cleanest_period": cleanest_pt["period"],
            "cleanest_avg_aqi": cleanest_pt["avg_aqi"],
        }

    # 6. Downsampled weather-vs-AQI scatter points for correlation plots (up to 120 points)
    scatter_df = df[["aqi", "temperature", "humidity", "wind_speed", "rainfall"]].dropna()
    weather_scatter: List[Dict[str, Any]] = []
    if not scatter_df.empty:
        sample_idx = np.linspace(0, len(scatter_df) - 1, min(120, len(scatter_df)), dtype=int)
        for idx in sample_idx:
            row = scatter_df.iloc[idx]
            weather_scatter.append({
                "aqi": round(float(row["aqi"]), 1),
                "temperature": round(float(row["temperature"]), 1),
                "humidity": round(float(row["humidity"]), 1),
                "wind_speed": round(float(row["wind_speed"]), 1),
                "rainfall": round(float(row["rainfall"]), 1),
            })

    result = {
        "city": city_name,
        "station": str(station_id) if station_id else None,
        "total_records": len(df),
        "start_time": df["timestamp"].iloc[0].to_pydatetime() if hasattr(df["timestamp"].iloc[0], "to_pydatetime") else df["timestamp"].iloc[0],
        "end_time": df["timestamp"].iloc[-1].to_pydatetime() if hasattr(df["timestamp"].iloc[-1], "to_pydatetime") else df["timestamp"].iloc[-1],
        "summary_statistics": summary_stats,
        "trend_data": trend_data,
        "correlations": {
            "pollutants": corr_cols,
            "matrix": corr_matrix
        },
        "seasonal_highs": seasonal_highs,
        "data_sources": data_sources,
        "compliance_summary": compliance_summary,
        "trend_summary": trend_summary,
        "weather_scatter": weather_scatter,
    }
    api_cache.set(cache_key, result, ttl=30.0)
    return result


def get_state_analytics(db: Session) -> Dict[str, Any]:
    """
    Aggregates the latest observation per active station into state-wise pollution comparisons
    across all Indian states present in the database.
    """
    from app.services.aqi_calculator import get_aqi_category

    subq = (
        db.query(
            AirQualityObservation.station_id,
            func.max(AirQualityObservation.timestamp).label("max_ts"),
        )
        .group_by(AirQualityObservation.station_id)
        .subquery()
    )
    rows = (
        db.query(AirQualityObservation, Station, City)
        .join(
            subq,
            (AirQualityObservation.station_id == subq.c.station_id)
            & (AirQualityObservation.timestamp == subq.c.max_ts),
        )
        .join(Station, AirQualityObservation.station_id == Station.id)
        .join(City, Station.city_id == City.id)
        .filter(Station.is_active == True)
        .all()
    )

    buckets: Dict[str, Dict[str, Any]] = {}
    for obs, st, city in rows:
        state = city.state or "Unknown"
        if state not in buckets:
            buckets[state] = {
                "state": state,
                "cities": set(),
                "station_count": 0,
                "aqi": [],
                "pm25": [],
                "pm10": [],
                "no2": [],
                "latest_timestamp": obs.timestamp,
            }
        b = buckets[state]
        b["cities"].add(city.name)
        b["station_count"] += 1
        b["aqi"].append(float(obs.aqi))
        if obs.pm25 is not None:
            b["pm25"].append(float(obs.pm25))
        if obs.pm10 is not None:
            b["pm10"].append(float(obs.pm10))
        if obs.no2 is not None:
            b["no2"].append(float(obs.no2))
        if obs.timestamp > b["latest_timestamp"]:
            b["latest_timestamp"] = obs.timestamp

    states_list = []
    for state, b in buckets.items():
        avg_aqi = sum(b["aqi"]) / len(b["aqi"])
        states_list.append({
            "state": state,
            "city_count": len(b["cities"]),
            "cities": sorted(b["cities"]),
            "station_count": b["station_count"],
            "avg_aqi": round(avg_aqi, 1),
            "min_aqi": round(min(b["aqi"]), 1),
            "max_aqi": round(max(b["aqi"]), 1),
            "avg_pm25": round(sum(b["pm25"]) / len(b["pm25"]), 1) if b["pm25"] else None,
            "avg_pm10": round(sum(b["pm10"]) / len(b["pm10"]), 1) if b["pm10"] else None,
            "avg_no2": round(sum(b["no2"]) / len(b["no2"]), 1) if b["no2"] else None,
            "category": get_aqi_category(avg_aqi),
            "last_updated": b["latest_timestamp"].isoformat(),
        })

    states_list.sort(key=lambda s: s["avg_aqi"], reverse=True)
    return {
        "total_states": len(states_list),
        "states": states_list,
    }


def compare_cities_history(
    db: Session,
    city_names: List[str],
    aggregation: str = "daily",
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
) -> Dict[str, Any]:
    """
    Returns aligned historical AQI and PM2.5 time series for 2 to 5 Indian cities
    over an optional date range.
    """
    period_set = set()
    series_by_city: Dict[str, Dict[str, Dict[str, Any]]] = {}

    for city_name in city_names[:5]:
        analytics = get_historical_analytics(
            db=db,
            city_name=city_name,
            start_date=start_date,
            end_date=end_date,
            aggregation=aggregation,
        )
        points_map = {}
        for pt in analytics.get("trend_data", []):
            p = pt["period"]
            period_set.add(p)
            points_map[p] = pt
        series_by_city[city_name] = points_map

    sorted_periods = sorted(period_set)
    # Keep at most 120 recent periods so charts remain crisp and fast
    if len(sorted_periods) > 120:
        sorted_periods = sorted_periods[-120:]

    timeline = []
    for p in sorted_periods:
        row: Dict[str, Any] = {"period": p}
        for city_name in city_names[:5]:
            pt = series_by_city.get(city_name, {}).get(p)
            row[city_name] = pt["avg_aqi"] if pt else None
            row[f"{city_name}_pm25"] = pt["avg_pm25"] if pt else None
        timeline.append(row)

    return {
        "cities": city_names[:5],
        "aggregation": aggregation,
        "periods_count": len(timeline),
        "timeline": timeline,
    }
