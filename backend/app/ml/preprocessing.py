import numpy as np
import pandas as pd
from typing import Tuple, List, Dict, Any

FEATURE_COLUMNS = [
    "hour_sin", "hour_cos",
    "month_sin", "month_cos",
    "day_of_week",
    "aqi_lag_1", "aqi_lag_6", "aqi_lag_12", "aqi_lag_24",
    "aqi_roll_mean_6", "aqi_roll_mean_24", "aqi_roll_std_24",
    "pm25_lag_1", "pm25_lag_24",
    "temperature", "humidity", "wind_speed", "rainfall",
    "station_id"
]

# Semantic groups for perturbation-based local Explainable AI
FEATURE_GROUPS: Dict[str, Dict[str, Any]] = {
    "Recent AQI Momentum": {
        "columns": ["aqi_lag_1", "aqi_lag_6", "aqi_lag_12", "aqi_lag_24", "aqi_roll_mean_6", "aqi_roll_mean_24", "aqi_roll_std_24"],
        "description": "Recent 1h–24h station AQI trajectory and volatility",
    },
    "PM2.5 Carryover": {
        "columns": ["pm25_lag_1", "pm25_lag_24"],
        "description": "Prior 1h and 24h fine particulate concentration levels",
    },
    "Diurnal Traffic & Boundary Cycle": {
        "columns": ["hour_sin", "hour_cos", "day_of_week"],
        "description": "Time-of-day rush-hour emissions and nocturnal boundary layer cycle",
    },
    "Wind & Rain Dispersion": {
        "columns": ["wind_speed", "rainfall"],
        "description": "Horizontal wind advection and wet deposition washout",
    },
    "Thermal & Humidity Regime": {
        "columns": ["temperature", "humidity"],
        "description": "Ambient temperature and relative humidity affecting aerosol condensation",
    },
    "Seasonal Background": {
        "columns": ["month_sin", "month_cos"],
        "description": "Seasonal emission and synoptic weather background",
    },
}

# Physical sensor sanity bounds (upper limits beyond which readings indicate sensor faults)
PHYSICAL_UPPER_BOUNDS: Dict[str, float] = {
    "aqi": 500.0,
    "pm25": 1500.0,
    "pm10": 2500.0,
    "no2": 1000.0,
    "so2": 2000.0,
    "co": 60.0,
    "o3": 1000.0,
    "humidity": 100.0,
    "wind_speed": 150.0,
    "rainfall": 500.0,
}


def clean_missing_observations(df: pd.DataFrame, max_ffill_gap: int = 3) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """
    Strictly causal missing-data and outlier preprocessing performed within each station:
    - Sorts chronologically per station.
    - Deduplicates identical (station_id, timestamp) rows keeping the last recorded entry.
    - Clamps physically impossible negative concentrations and extreme sensor faults to NaN.
    - Forward-fills short sensor dropouts (up to `max_ffill_gap` consecutive hours) with zero
      backward leakage from future observations.
    Returns (cleaned_df, missing_report).
    """
    cleaned = df.copy()
    if not np.issubdtype(cleaned["timestamp"].dtype, np.datetime64):
        cleaned["timestamp"] = pd.to_datetime(cleaned["timestamp"])

    pollutant_cols = [c for c in ["aqi", "pm25", "pm10", "no2", "so2", "co", "o3"] if c in cleaned.columns]
    weather_cols = [c for c in ["temperature", "humidity", "wind_speed", "rainfall"] if c in cleaned.columns]

    raw_rows = len(cleaned)
    cleaned = cleaned.sort_values(by=["station_id", "timestamp"]).drop_duplicates(
        subset=["station_id", "timestamp"], keep="last"
    ).reset_index(drop=True)
    duplicates_removed = raw_rows - len(cleaned)

    negative_fixed = 0
    for col in pollutant_cols + [c for c in ["humidity", "wind_speed", "rainfall"] if c in cleaned.columns]:
        neg_mask = cleaned[col] < 0
        if neg_mask.any():
            negative_fixed += int(neg_mask.sum())
            cleaned.loc[neg_mask, col] = np.nan

    outliers_fixed = 0
    for col, upper in PHYSICAL_UPPER_BOUNDS.items():
        if col in cleaned.columns:
            out_mask = cleaned[col] > upper
            if out_mask.any():
                outliers_fixed += int(out_mask.sum())
                cleaned.loc[out_mask, col] = np.nan

    if "temperature" in cleaned.columns:
        temp_out = (cleaned["temperature"] < -30.0) | (cleaned["temperature"] > 60.0)
        if temp_out.any():
            outliers_fixed += int(temp_out.sum())
            cleaned.loc[temp_out, "temperature"] = np.nan

    before_missing = {c: int(cleaned[c].isna().sum()) for c in pollutant_cols + weather_cols}

    # Strictly causal forward fill bounded by max_ffill_gap hours inside each station
    fill_targets = pollutant_cols + weather_cols
    if fill_targets:
        cleaned[fill_targets] = (
            cleaned.groupby("station_id", sort=False)[fill_targets]
            .ffill(limit=max_ffill_gap)
        )

    after_missing = {c: int(cleaned[c].isna().sum()) for c in pollutant_cols + weather_cols}
    filled_counts = {c: before_missing[c] - after_missing[c] for c in fill_targets if before_missing[c] > after_missing[c]}

    report = {
        "raw_rows": raw_rows,
        "duplicates_removed": duplicates_removed,
        "negative_values_cleaned": negative_fixed,
        "outliers_cleaned": outliers_fixed,
        "missing_before": before_missing,
        "missing_after": after_missing,
        "forward_filled": filled_counts,
        "max_ffill_gap_hours": max_ffill_gap,
    }
    return cleaned, report


def create_engineered_features(df: pd.DataFrame, impute_weather: bool = True) -> pd.DataFrame:
    """
    Transforms raw air quality and meteorological observations into rich temporal
    and autoregressive features for ML training and forecasting.
    Carefully ensures no future leakage occurs: all rolling windows are closed on left/current.
    """
    df, _ = clean_missing_observations(df)

    # Cyclical hour and month encoding
    hour = df["timestamp"].dt.hour
    month = df["timestamp"].dt.month
    df["hour_sin"] = np.sin(2 * np.pi * hour / 24.0)
    df["hour_cos"] = np.cos(2 * np.pi * hour / 24.0)
    df["month_sin"] = np.sin(2 * np.pi * month / 12.0)
    df["month_cos"] = np.cos(2 * np.pi * month / 12.0)
    df["day_of_week"] = df["timestamp"].dt.dayofweek

    # Station-wise autoregressive lags and rolling statistics
    grouped = df.groupby("station_id")

    df["aqi_lag_1"] = grouped["aqi"].shift(1)
    df["aqi_lag_6"] = grouped["aqi"].shift(6)
    df["aqi_lag_12"] = grouped["aqi"].shift(12)
    df["aqi_lag_24"] = grouped["aqi"].shift(24)

    df["aqi_roll_mean_6"] = grouped["aqi"].transform(lambda s: s.shift(1).rolling(window=6, min_periods=3).mean())
    df["aqi_roll_mean_24"] = grouped["aqi"].transform(lambda s: s.shift(1).rolling(window=24, min_periods=12).mean())
    df["aqi_roll_std_24"] = grouped["aqi"].transform(lambda s: s.shift(1).rolling(window=24, min_periods=12).std().fillna(0))

    df["pm25_lag_1"] = grouped["pm25"].shift(1)
    df["pm25_lag_24"] = grouped["pm25"].shift(24)

    # Handle missing weather or drop initial lag warmup rows
    df = df.dropna(subset=["aqi_lag_24", "aqi"]).reset_index(drop=True)

    if impute_weather:
        weather_cols = ["temperature", "humidity", "wind_speed", "rainfall"]
        for wc in weather_cols:
            if wc in df.columns:
                med = df[wc].median()
                df[wc] = df[wc].fillna(0.0 if pd.isna(med) else med)

    return df


def impute_weather_split(
    train_df: pd.DataFrame,
    test_df: pd.DataFrame,
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """
    Imputes missing meteorological values using medians computed strictly from
    the training split to prevent data leakage into the held-out test split.
    """
    train_out = train_df.copy()
    test_out = test_df.copy()
    weather_cols = ["temperature", "humidity", "wind_speed", "rainfall"]
    defaults = {"temperature": 25.0, "humidity": 55.0, "wind_speed": 6.0, "rainfall": 0.0}
    for wc in weather_cols:
        if wc in train_out.columns:
            med = train_out[wc].median()
            fill_val = defaults.get(wc, 0.0) if pd.isna(med) else float(med)
            train_out[wc] = train_out[wc].fillna(fill_val)
            if wc in test_out.columns:
                test_out[wc] = test_out[wc].fillna(fill_val)
    return train_out, test_out


def chronological_train_test_split(
    df: pd.DataFrame, 
    test_ratio: float = 0.2
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """
    Splits time series data chronologically across all stations so the model is
    tested strictly on the future held-out time horizon.
    """
    if df.empty:
        return df.copy(), df.copy()

    df = df.sort_values(by="timestamp").reset_index(drop=True)
    split_idx = max(1, min(len(df) - 1, int(len(df) * (1.0 - test_ratio))))
    split_timestamp = df.iloc[split_idx]["timestamp"]

    train_df = df[df["timestamp"] < split_timestamp].copy()
    test_df = df[df["timestamp"] >= split_timestamp].copy()

    # Fallback to index split if all rows share the exact split_timestamp
    if train_df.empty or test_df.empty:
        train_df = df.iloc[:split_idx].copy()
        test_df = df.iloc[split_idx:].copy()

    return train_df, test_df
