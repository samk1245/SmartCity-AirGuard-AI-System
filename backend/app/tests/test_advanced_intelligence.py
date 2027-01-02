from datetime import datetime, timedelta
import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from app.main import app
from app.ml.preprocessing import clean_missing_observations
from app.ml.predict import generate_forecast

client = TestClient(app)


def test_clean_missing_observations_physical_outliers():
    base = datetime(2026, 6, 1, 0, 0)
    rows = [
        {"timestamp": base + timedelta(hours=0), "station_id": 1, "aqi": 110.0, "pm25": 60.0, "humidity": 55.0},
        {"timestamp": base + timedelta(hours=1), "station_id": 1, "aqi": 999.0, "pm25": 2400.0, "humidity": 180.0},
    ]
    cleaned, report = clean_missing_observations(pd.DataFrame(rows), max_ffill_gap=2)
    assert report["outliers_cleaned"] >= 3
    # Hour 1 extreme values clamped to NaN then causally forward-filled from hour 0
    assert float(cleaned.iloc[1]["aqi"]) == 110.0
    assert float(cleaned.iloc[1]["pm25"]) == 60.0
    assert float(cleaned.iloc[1]["humidity"]) == 55.0


def test_forecast_includes_explainability_and_source():
    locs = client.get("/api/locations").json()
    station_id = locs[0]["stations"][0]["id"]
    res = client.post(f"/api/predictions/forecast?station_id={station_id}&horizon_hours=72")
    assert res.status_code == 200
    data = res.json()
    assert len(data["forecasts"]) == 72
    assert "data_source" in data
    assert isinstance(data.get("explainability"), list)
    assert len(data["explainability"]) >= 4
    total_share = sum(d["share_percent"] for d in data["explainability"])
    assert total_share >= 99.0 or total_share == 0.0


def test_explain_and_backtest_endpoints():
    locs = client.get("/api/locations").json()
    station_id = locs[0]["stations"][0]["id"]

    exp = client.get(f"/api/predictions/explain?station_id={station_id}")
    assert exp.status_code == 200
    exp_data = exp.json()
    assert "drivers" in exp_data
    assert len(exp_data["drivers"]) >= 4

    bt = client.get(f"/api/predictions/backtest?station_id={station_id}&hours=48")
    assert bt.status_code == 200
    bt_data = bt.json()
    assert bt_data["matched_count"] >= 24
    assert bt_data["metrics"] is not None
    assert "mae" in bt_data["metrics"]
    assert "rmse" in bt_data["metrics"]
    assert "r2" in bt_data["metrics"]


def test_anomalies_and_zone_insights_endpoints():
    anom = client.get("/api/analytics/anomalies?city_name=Delhi&z_threshold=2.5&limit=20")
    assert anom.status_code == 200
    adata = anom.json()
    assert adata["total_analyzed"] > 0
    assert "anomaly_count" in adata
    assert "anomalies" in adata
    assert "timeline" in adata

    zones = client.get("/api/analytics/zone-insights")
    assert zones.status_code == 200
    zdata = zones.json()
    assert zdata["total_stations"] >= 10
    assert len(zdata["zones"]) >= 2
    assert len(zdata["insights"]) >= 1


def test_model_comparison_and_date_validation():
    cmp_res = client.get("/api/models/comparison")
    assert cmp_res.status_code == 200
    cdata = cmp_res.json()
    assert "active_version" in cdata
    assert "models" in cdata

    bad_dates = client.get(
        "/api/air-quality/summary?city_name=Delhi&start_date=2026-10-10T00:00:00&end_date=2026-10-01T00:00:00"
    )
    assert bad_dates.status_code == 400


def test_travel_route_unknown_city_returns_404():
    res = client.get("/api/travel/route-analysis?origin=NonExistentCityXYZ&destination=Delhi")
    assert res.status_code == 404
