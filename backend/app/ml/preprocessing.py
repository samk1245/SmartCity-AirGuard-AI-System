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

def create_engineered_features(df: pd.DataFrame, impute_weather: bool = True) -> pd.DataFrame:
    """
    Transforms raw air quality and meteorological observations into rich temporal
    and autoregressive features for ML training and forecasting.
    Carefully ensures no future leakage occurs: all rolling windows are closed on left/current.
    """
    df = df.copy()
    if not np.issubdtype(df["timestamp"].dtype, np.datetime64):
        df["timestamp"] = pd.to_datetime(df["timestamp"])

    # Sort strictly chronologically within each station
    df = df.sort_values(by=["station_id", "timestamp"]).reset_index(drop=True)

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
