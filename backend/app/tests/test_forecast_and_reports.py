from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _first_station_id() -> int:
    locs = client.get("/api/locations").json()
    return locs[0]["stations"][0]["id"]


def test_forecast_24h_7d_30d_horizons():
    station_id = _first_station_id()

    # 24-hour forecast
    r24 = client.post(f"/api/predictions/forecast?station_id={station_id}&horizon_hours=24")
    assert r24.status_code == 200, r24.text
    d24 = r24.json()
    assert len(d24["forecasts"]) == 24

    # 7-day (168h) forecast
    r7d = client.post(f"/api/predictions/forecast?station_id={station_id}&horizon_hours=168")
    assert r7d.status_code == 200, r7d.text
    d7d = r7d.json()
    assert d7d["forecasts"][-1]["horizon_hours"] == 168
    assert d7d["forecasts"][-1]["confidence_upper"] >= d7d["forecasts"][-1]["confidence_lower"]

    # 30-day (720h) forecast
    r30d = client.post(f"/api/predictions/forecast?station_id={station_id}&horizon_hours=720")
    assert r30d.status_code == 200, r30d.text
    d30d = r30d.json()
    assert d30d["forecasts"][-1]["horizon_hours"] == 720
    # Uncertainty should widen over longer horizons
    first_band = d30d["forecasts"][0]["confidence_upper"] - d30d["forecasts"][0]["confidence_lower"]
    last_band = d30d["forecasts"][-1]["confidence_upper"] - d30d["forecasts"][-1]["confidence_lower"]
    assert last_band >= first_band

    # Prediction history endpoint
    hist = client.get(f"/api/predictions/history?station_id={station_id}&limit=20")
    assert hist.status_code == 200
    assert hist.json()["count"] > 0


def test_hotspots_and_seasonal_analytics():
    hotspots = client.get("/api/analytics/hotspots?threshold_aqi=50&limit=10")
    assert hotspots.status_code == 200
    hdata = hotspots.json()
    assert "hotspots" in hdata
    assert hdata["total_hotspots"] >= len(hdata["hotspots"])

    seasonal = client.get("/api/analytics/seasonal?city_name=Delhi")
    assert seasonal.status_code == 200
    sdata = seasonal.json()
    assert len(sdata["seasons"]) == 4


def test_reports_csv_and_pdf_export():
    csv_resp = client.get("/api/reports/export?city_name=Delhi&report_type=executive&format=csv")
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    assert "Period,City,Report_Type,Avg_AQI" in csv_resp.text

    pdf_resp = client.get("/api/reports/export?city_name=Delhi&report_type=compliance&format=pdf")
    assert pdf_resp.status_code == 200
    assert "application/pdf" in pdf_resp.headers["content-type"]
    assert pdf_resp.content.startswith(b"%PDF-1.4")
    assert b"%%EOF" in pdf_resp.content
