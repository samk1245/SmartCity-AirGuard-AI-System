from datetime import datetime, timedelta
import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from app.main import app
from app.db.database import engine, SessionLocal
from app.db.migrations import ensure_schema_migrations
from app.models.models import AlertRecord, AirQualityObservation, Station
from app.ml.preprocessing import clean_missing_observations
from app.ml.evaluate import compute_regression_metrics, compute_residual_diagnostics
from app.ml.train import _build_regressor
from app.services.alert_service import check_and_create_observation_alerts

client = TestClient(app)


def test_schema_migrations_idempotent():
    """Calling ensure_schema_migrations multiple times must succeed cleanly."""
    ensure_schema_migrations(engine)
    ensure_schema_migrations(engine)


def test_clean_missing_observations_causal_only():
    """Verify causal forward fill does not leak future values backward into earlier NaNs."""
    base = datetime(2026, 5, 1, 0, 0)
    rows = [
        {"timestamp": base + timedelta(hours=0), "station_id": 1, "aqi": np.nan, "pm25": np.nan, "temperature": 25.0},
        {"timestamp": base + timedelta(hours=1), "station_id": 1, "aqi": 100.0, "pm25": 55.0, "temperature": 26.0},
        {"timestamp": base + timedelta(hours=2), "station_id": 1, "aqi": np.nan, "pm25": np.nan, "temperature": 27.0},
        {"timestamp": base + timedelta(hours=3), "station_id": 1, "aqi": -10.0, "pm25": 60.0, "temperature": 28.0},
        # Duplicate timestamp should be deduplicated
        {"timestamp": base + timedelta(hours=1), "station_id": 1, "aqi": 105.0, "pm25": 58.0, "temperature": 26.5},
    ]
    cleaned, report = clean_missing_observations(pd.DataFrame(rows), max_ffill_gap=2)
    assert report["duplicates_removed"] == 1
    assert report["negative_values_cleaned"] == 1
    # First row must remain NaN (no backward fill from future!)
    assert pd.isna(cleaned.iloc[0]["aqi"])
    # Hour 2 should forward-fill from deduplicated hour 1 (105.0)
    assert float(cleaned.iloc[2]["aqi"]) == 105.0
    # Negative hour 3 was clamped to NaN then causally forward-filled from hour 2
    assert float(cleaned.iloc[3]["aqi"]) == 105.0


def test_evaluate_baselines_and_residuals():
    y_true = np.array([100.0, 120.0, 140.0, 160.0, 180.0])
    y_pred = np.array([102.0, 118.0, 142.0, 155.0, 183.0])
    mean_base = np.full_like(y_true, 140.0)
    lag1_base = np.array([95.0, 100.0, 120.0, 140.0, 160.0])
    lag24_base = np.array([110.0, 105.0, 115.0, 130.0, 150.0])

    metrics = compute_regression_metrics(
        y_true, y_pred,
        baseline_pred=mean_base,
        persistence_lag1_pred=lag1_base,
        persistence_lag24_pred=lag24_base,
    )
    assert metrics["mae"] < metrics["baseline_mae"]
    assert metrics["mae"] < metrics["persistence_lag1_mae"]
    assert metrics["mae"] < metrics["persistence_lag24_mae"]
    assert "vs_lag1_improvement_percent" in metrics

    diag = compute_residual_diagnostics(y_true, y_pred)
    assert len(diag["histogram"]) == 10
    assert "mean_bias" in diag["summary"]
    assert "p90_abs_error" in diag["summary"]


def test_additional_regressors_buildable():
    for name in ("HistGradientBoosting", "RandomForest", "ExtraTrees", "Ridge"):
        reg = _build_regressor(name)
        assert hasattr(reg, "fit") and hasattr(reg, "predict")


def test_model_versions_and_audit_endpoints():
    versions_res = client.get("/api/models/versions")
    assert versions_res.status_code == 200
    vdata = versions_res.json()
    assert vdata["total"] >= 1
    assert any(v["is_active"] for v in vdata["versions"])

    # Invalid version activation returns 404
    bad_res = client.post("/api/models/activate/nonexistent_version_xyz")
    assert bad_res.status_code == 404

    locs = client.get("/api/locations").json()
    station_id = locs[0]["stations"][0]["id"]
    audit_res = client.get(f"/api/predictions/audit?station_id={station_id}&limit=10")
    assert audit_res.status_code == 200
    assert "matched_count" in audit_res.json()
    assert "points" in audit_res.json()


def test_alert_deduplication_read_dismiss_and_notification_status():
    status_res = client.get("/api/alerts/notification-status")
    assert status_res.status_code == 200
    assert "email_configured" in status_res.json()

    db = SessionLocal()
    created_id = None
    try:
        st = db.query(Station).first()
        assert st is not None
        ts = datetime.utcnow().replace(minute=0, second=0, microsecond=0)
        obs = AirQualityObservation(
            station_id=st.id,
            timestamp=ts,
            aqi=425.0,
            aqi_category="Severe",
            primary_pollutant="pm25",
            pm25=290.0,
        )
        # Clear any colliding event_key from prior test runs
        from app.services.alert_service import _build_event_key
        ek = _build_event_key(st.id, "pm25", "Critical", ts)
        db.query(AlertRecord).filter(AlertRecord.event_key == ek).delete()
        db.commit()

        a1 = check_and_create_observation_alerts(db, obs)
        # Even if a1 is None due to an existing 4h cooldown alert, verify dedup holds
        a2 = check_and_create_observation_alerts(db, obs)
        assert a2 is None, "Duplicate alert should be suppressed for same event window"

        target_alert = a1 or db.query(AlertRecord).order_by(AlertRecord.id.desc()).first()
        assert target_alert is not None
        if a1 is not None:
            created_id = a1.id
            assert a1.health_recommendation is not None

            read_resp = client.patch(f"/api/alerts/{a1.id}/read")
            assert read_resp.status_code == 200
            assert read_resp.json()["is_read"] is True

            dismiss_resp = client.patch(f"/api/alerts/{a1.id}/dismiss")
            assert dismiss_resp.status_code == 200
            assert dismiss_resp.json()["is_dismissed"] is True

            # Dismissed alert should not appear in default feed
            feed = client.get("/api/alerts?limit=50").json()
            assert all(item["id"] != a1.id for item in feed["recent_alerts"])
    finally:
        if created_id is not None:
            db.query(AlertRecord).filter(AlertRecord.id == created_id).delete()
            db.commit()
        db.close()

    mark_all = client.post("/api/alerts/mark-all-read")
    assert mark_all.status_code == 200
    assert "marked_read" in mark_all.json()


def test_state_analytics_and_compare_history():
    state_res = client.get("/api/analytics/states")
    assert state_res.status_code == 200
    sdata = state_res.json()
    assert sdata["total_states"] >= 1
    assert "avg_aqi" in sdata["states"][0]

    hist_cmp = client.get("/api/air-quality/compare/history?cities=Delhi,Bengaluru&aggregation=daily")
    assert hist_cmp.status_code == 200
    hdata = hist_cmp.json()
    assert hdata["aggregation"] == "daily"
    assert len(hdata["timeline"]) > 0


def test_health_recommendations_with_forecast_windows():
    locs = client.get("/api/locations").json()
    station_id = locs[0]["stations"][0]["id"]
    res = client.get(f"/api/health-recommendations?aqi=180&category=Moderate&station_id={station_id}")
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data.get("best_outdoor_windows"), list)
    assert len(data["best_outdoor_windows"]) >= 1


def test_reports_export_with_date_range_and_comparison():
    pdf_res = client.get(
        "/api/reports/export?city_name=Delhi&report_type=compliance&format=pdf"
        "&start_date=2026-09-01T00:00:00&end_date=2026-10-31T00:00:00&cities=Delhi,Bengaluru"
    )
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF-1.4")
    assert b"MULTI-CITY COMPARISON" in pdf_res.content

    csv_res = client.get(
        "/api/reports/export?city_name=Delhi&report_type=executive&format=csv"
        "&cities=Delhi,Bengaluru"
    )
    assert csv_res.status_code == 200
    assert "CITY_COMPARISON" in csv_res.text


def test_summary_analytics_includes_compliance_trend_and_sources():
    res = client.get("/api/air-quality/summary?city_name=Delhi&aggregation=daily")
    assert res.status_code == 200
    data = res.json()
    assert "data_sources" in data and len(data["data_sources"]) >= 1
    assert data["compliance_summary"] is not None
    assert data["trend_summary"] is not None
    assert data["trend_summary"]["direction"] in ("improving", "worsening", "stable")


def test_atmospheric_inversion_query_params():
    res = client.get("/api/atmospheric/inversion?temperature=22&humidity=75&wind_speed=3.5&hour=2")
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data, dict)
