from datetime import datetime, timedelta
import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from app.main import app
from app.ml.preprocessing import (
    create_engineered_features,
    chronological_train_test_split,
    impute_weather_split,
    FEATURE_COLUMNS,
)
from app.ml.predict import generate_forecast

client = TestClient(app)


def test_preprocessing_no_imputation_leakage():
    """Ensure weather medians are computed strictly from train split, not test split."""
    base = datetime(2026, 1, 1, 0, 0)
    rows = []
    for i in range(80):
        rows.append(
            {
                "timestamp": base + timedelta(hours=i),
                "station_id": 1,
                "aqi": 100.0 + (i % 15),
                "pm25": 55.0 + (i % 10),
                "temperature": 20.0 if i < 60 else 999.0,  # extreme value only in test
                "humidity": 50.0 if i < 60 else np.nan,
                "wind_speed": 5.0,
                "rainfall": 0.0,
            }
        )
    raw_df = pd.DataFrame(rows)
    feat_df = create_engineered_features(raw_df, impute_weather=False)
    train_df, test_df = chronological_train_test_split(feat_df, test_ratio=0.25)

    # Inject a NaN into train_df humidity to verify train median (50.0) is used
    train_df.loc[train_df.index[0], "humidity"] = np.nan
    train_imp, test_imp = impute_weather_split(train_df, test_df)

    assert train_imp["humidity"].isna().sum() == 0
    assert test_imp["humidity"].isna().sum() == 0
    assert float(test_imp["humidity"].iloc[0]) == 50.0
    assert train_df["timestamp"].max() <= test_df["timestamp"].min()
    for col in FEATURE_COLUMNS:
        assert col in train_imp.columns


def test_forecast_includes_ml_pm25_pm10_and_intervals():
    locs = client.get("/api/locations").json()
    station_id = locs[0]["stations"][0]["id"]
    res = generate_forecast(station_id=station_id, horizon_hours=6)

    assert len(res["forecasts"]) == 6
    for pt in res["forecasts"]:
        assert pt["predicted_aqi"] > 0
        assert pt["predicted_pm25"] is not None and pt["predicted_pm25"] > 0
        assert pt["predicted_pm10"] is not None and pt["predicted_pm10"] > 0
        assert pt["confidence_lower"] <= pt["confidence_upper"]


def test_model_metrics_includes_feature_importances():
    res = client.get("/api/models/metrics")
    assert res.status_code == 200
    data = res.json()
    assert "metrics" in data
    assert "r2" in data["metrics"]
    assert "mae" in data["metrics"]
    assert "rmse" in data["metrics"]
    assert isinstance(data.get("feature_importances"), list)
    assert len(data["feature_importances"]) > 0


def test_alert_rules_crud_and_evaluate():
    create_res = client.post(
        "/api/alerts/rules",
        json={
            "name": "Test High AQI Rule",
            "city_name": "Delhi",
            "pollutant": "aqi",
            "threshold": 50.0,
            "severity": "Warning",
        },
    )
    assert create_res.status_code == 201
    rule = create_res.json()
    rule_id = rule["id"]

    list_res = client.get("/api/alerts/rules")
    assert list_res.status_code == 200
    assert any(r["id"] == rule_id for r in list_res.json())

    eval_res = client.post("/api/alerts/evaluate")
    assert eval_res.status_code == 200
    assert eval_res.json()["evaluated_rules"] >= 1

    del_res = client.delete(f"/api/alerts/rules/{rule_id}")
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True


def test_compare_cities_enriched_pollutants():
    res = client.get("/api/air-quality/compare?cities=Delhi,Bengaluru")
    assert res.status_code == 200
    data = res.json()
    assert len(data["comparison"]) == 2
    delhi = data["comparison"][0]
    if delhi.get("available"):
        assert "avg_pm25" in delhi
        assert "avg_pm10" in delhi
        assert "avg_temperature" in delhi
