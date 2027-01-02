import os
import json
import io
from datetime import datetime
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, desc, extract

from app.db.database import get_db
from app.models.models import (
    City, Station, AirQualityObservation, ForecastRecord, ModelMetadata, AlertRecord
)
from app.schemas.schemas import (
    HealthResponse, CityResponse, StationResponse,
    CurrentAirQualitySummary, AirQualityReading,
    HistoricalAnalyticsResponse, ForecastResponse,
    ModelTrainRequest, ModelMetricsResponse,
    AlertItem, AlertSummary, AlertRuleCreate, AlertRuleResponse,
    MapStationListResponse, StationMapItem
)
from app.services.aqi_calculator import get_aqi_category
from app.services.analytics_service import (
    get_historical_analytics,
    get_state_analytics,
    compare_cities_history,
)
from app.services.alert_service import (
    get_alerts_list, acknowledge_alert,
    mark_alert_read, dismiss_alert, mark_all_alerts_read,
    list_alert_rules, create_alert_rule, delete_alert_rule, evaluate_alert_rules,
)
from app.services.email_service import get_email_service_status
from app.services.dataset_service import validate_and_import_csv
from app.services.india_locations import get_all_states, get_cities_for_state, search_cities_india, get_state_summary
from app.services.health_recommendations import get_health_recommendations
from app.services.atmospheric_inversion_service import calculate_boundary_layer_dynamics
from app.services.travel_advisor_service import analyze_travel_route
from app.services.report_service import build_environmental_csv, build_environmental_pdf
from app.services.anomaly_service import detect_pollution_anomalies
from app.services.zone_insights_service import get_zone_pollution_insights
from app.ml.train import train_and_save_model
from app.ml.predict import (
    generate_forecast,
    get_latest_model_bundle,
    list_model_versions,
    activate_model_version,
    audit_forecasts_vs_actuals,
    backtest_station_predictions,
)
from app.core.config import settings
from app.core.cache import api_cache

router = APIRouter()


def _get_latest_observations_map(
    db: Session, station_ids: Optional[List[int]] = None
) -> Dict[int, AirQualityObservation]:
    """Fetch the latest observation per station in a single SQL query (avoids N+1)."""
    subq = db.query(
        AirQualityObservation.station_id,
        func.max(AirQualityObservation.timestamp).label("max_ts"),
    )
    if station_ids is not None:
        if not station_ids:
            return {}
        subq = subq.filter(AirQualityObservation.station_id.in_(station_ids))
    subq = subq.group_by(AirQualityObservation.station_id).subquery()

    rows = (
        db.query(AirQualityObservation)
        .join(
            subq,
            (AirQualityObservation.station_id == subq.c.station_id)
            & (AirQualityObservation.timestamp == subq.c.max_ts),
        )
        .all()
    )
    return {obs.station_id: obs for obs in rows}

# 1. Health check
@router.get("/health", response_model=HealthResponse, tags=["System"])
def health_check(db: Session = Depends(get_db)):
    active_stations = db.query(Station).filter(Station.is_active == True).count()
    bundle = get_latest_model_bundle()
    return HealthResponse(
        status="healthy",
        project=settings.PROJECT_NAME,
        version=settings.VERSION,
        timestamp=datetime.utcnow(),
        database_connected=True,
        active_stations_count=active_stations,
        models_available=(bundle is not None)
    )

# 2. Locations (Cities & Monitoring Stations)
@router.get("/locations", response_model=List[CityResponse], tags=["Locations"])
def get_locations(db: Session = Depends(get_db)):
    cached = api_cache.get("locations_all")
    if cached is not None:
        return cached

    cities = db.query(City).options(joinedload(City.stations)).all()
    result = []
    for city in cities:
        stations = [
            StationResponse(
                id=st.id,
                city_id=st.city_id,
                city_name=city.name,
                name=st.name,
                code=st.code,
                latitude=st.latitude,
                longitude=st.longitude,
                elevation=st.elevation,
                is_active=st.is_active
            )
            for st in city.stations
        ]
        result.append(
            CityResponse(
                id=city.id,
                name=city.name,
                state=city.state,
                country=city.country,
                latitude=city.latitude,
                longitude=city.longitude,
                stations=stations
            )
        )
    api_cache.set("locations_all", result, ttl=60.0)
    return result

# 3. Current Air Quality Dashboard Overview
@router.get("/air-quality/current", response_model=CurrentAirQualitySummary, tags=["Air Quality"])
def get_current_air_quality(
    city_name: Optional[str] = None,
    station_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    cache_key = f"current_aq:{city_name or 'all'}:{station_id or 'all'}"
    cached = api_cache.get(cache_key)
    if cached is not None:
        return cached

    query = db.query(Station).options(joinedload(Station.city)).filter(Station.is_active == True)
    if city_name:
        query = query.join(City).filter(City.name.ilike(f"%{city_name}%"))
    if station_id:
        query = query.filter(Station.id == station_id)

    stations = query.all()
    if not stations:
        raise HTTPException(status_code=404, detail="No matching stations found.")

    latest_map = _get_latest_observations_map(db, [st.id for st in stations])
    readings: List[AirQualityReading] = []
    for st in stations:
        latest = latest_map.get(st.id)

        if latest:
            readings.append(
                AirQualityReading(
                    timestamp=latest.timestamp,
                    station_id=st.id,
                    station_name=st.name,
                    city_name=st.city.name if st.city else "Unknown",
                    aqi=latest.aqi,
                    aqi_category=latest.aqi_category,
                    primary_pollutant=latest.primary_pollutant,
                    pm25=latest.pm25,
                    pm10=latest.pm10,
                    no2=latest.no2,
                    so2=latest.so2,
                    co=latest.co,
                    o3=latest.o3,
                    temperature=latest.temperature,
                    humidity=latest.humidity,
                    wind_speed=latest.wind_speed,
                    rainfall=latest.rainfall,
                    data_source=latest.data_source
                )
            )

    if not readings:
        raise HTTPException(status_code=404, detail="No current observation records found.")

    avg_aqi = round(sum(r.aqi for r in readings) / len(readings), 1)
    overall_cat = get_aqi_category(avg_aqi)

    highest_station = max(readings, key=lambda r: r.aqi)
    lowest_station = min(readings, key=lambda r: r.aqi)

    unread_alerts = (
        db.query(AlertRecord)
        .filter((AlertRecord.is_dismissed == False) | (AlertRecord.is_dismissed == None))
        .filter(AlertRecord.is_acknowledged == False)
        .count()
    )
    latest_update = max(r.timestamp for r in readings)

    result = CurrentAirQualitySummary(
        overall_aqi=avg_aqi,
        overall_category=overall_cat,
        highest_polluted_station={
            "station_name": highest_station.station_name,
            "city": highest_station.city_name,
            "aqi": highest_station.aqi,
            "category": highest_station.aqi_category,
            "pollutant": highest_station.primary_pollutant
        },
        cleanest_station={
            "station_name": lowest_station.station_name,
            "city": lowest_station.city_name,
            "aqi": lowest_station.aqi,
            "category": lowest_station.aqi_category
        },
        readings=readings,
        last_updated=latest_update,
        active_alerts_count=unread_alerts
    )
    api_cache.set(cache_key, result, ttl=15.0)
    return result

# 4. Historical Trends and Summary Analytics
@router.get("/air-quality/summary", response_model=HistoricalAnalyticsResponse, tags=["Historical Analytics"])
def get_historical_summary(
    station_id: Optional[int] = None,
    city_name: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    aggregation: str = Query("daily", pattern="^(hourly|daily|weekly|monthly)$"),
    db: Session = Depends(get_db)
):
    try:
        analytics = get_historical_analytics(
            db=db,
            station_id=station_id,
            city_name=city_name,
            start_date=start_date,
            end_date=end_date,
            aggregation=aggregation
        )
        return analytics
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

# 5. Export Historical Observations to CSV
@router.get("/data/export", tags=["Data Integration"])
def export_historical_csv(
    station_id: Optional[int] = None,
    city_name: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(AirQualityObservation).join(Station)
    if city_name:
        query = query.join(City).filter(City.name.ilike(f"%{city_name}%"))
    if station_id:
        query = query.filter(AirQualityObservation.station_id == station_id)

    records = query.order_by(AirQualityObservation.timestamp.asc()).all()
    if not records:
        raise HTTPException(status_code=404, detail="No observations to export.")

    rows = [
        f"timestamp,city,station,aqi,category,pm25,pm10,no2,so2,co,o3,temperature,humidity,wind_speed\n"
    ]
    for r in records:
        st_name = r.station.name.replace(",", " ")
        c_name = r.station.city.name if r.station.city else "India"
        rows.append(
            f"{r.timestamp.isoformat()},{c_name},{st_name},{r.aqi},{r.aqi_category},"
            f"{r.pm25 or ''},{r.pm10 or ''},{r.no2 or ''},{r.so2 or ''},{r.co or ''},{r.o3 or ''},"
            f"{r.temperature or ''},{r.humidity or ''},{r.wind_speed or ''}\n"
        )

    content = "".join(rows)
    return Response(
        content=content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=airguard_historical_export.csv"}
    )

# 6. Upload Dataset CSV
@router.post("/data/upload", tags=["Data Integration"])
async def upload_dataset_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files (.csv) are accepted.")

    content = await file.read()
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File size exceeds maximum 25 MB limit.")

    report = validate_and_import_csv(db=db, file_bytes=content, filename=file.filename)
    api_cache.invalidate()
    return report

# 7. AI Forecasting
@router.post("/predictions/forecast", response_model=ForecastResponse, tags=["Forecasting"])
def forecast_air_quality(
    station_id: int = Query(..., description="Target Monitoring Station ID"),
    horizon_hours: int = Query(24, ge=1, le=720, description="Forecast horizon (1 to 720 hours / 30 days ahead)"),
    db: Session = Depends(get_db)
):
    try:
        forecast = generate_forecast(station_id=station_id, horizon_hours=horizon_hours, db=db)
        return forecast
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))

# 8. Model Training & Retraining
@router.post("/models/train", tags=["Machine Learning"])
def train_model_endpoint(req: ModelTrainRequest, db: Session = Depends(get_db)):
    try:
        result = train_and_save_model(
            model_type=req.model_type,
            test_ratio=req.test_size_ratio,
            target_col=req.target_pollutant
        )
        api_cache.invalidate()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Model training failed: {str(e)}")

# 9. Model Metrics & Evaluation
@router.get("/models/metrics", tags=["Machine Learning"])
def get_model_metrics(db: Session = Depends(get_db)):
    meta = db.query(ModelMetadata).filter(ModelMetadata.is_active == True).first()
    if not meta:
        raise HTTPException(status_code=404, detail="No active trained model found.")

    metrics = json.loads(meta.metrics_json)
    features = json.loads(meta.features_json)

    # Fetch last 60 actual vs predicted points, feature importances & residual diagnostics from active bundle
    bundle = get_latest_model_bundle(db)
    sample_points = []
    feature_importances = []
    pm25_metrics = None
    pm10_metrics = None
    pollutant_metrics = None
    cv_metrics = None
    model_comparison = []
    residuals_summary = None
    residual_histogram = []
    data_quality = None
    if bundle:
        sample_points = bundle.get("actual_vs_predicted_sample", [])
        feature_importances = bundle.get("feature_importances", [])
        pm25_metrics = bundle.get("pm25_metrics")
        pm10_metrics = bundle.get("pm10_metrics")
        pollutant_metrics = bundle.get("pollutant_metrics")
        cv_metrics = bundle.get("cv_metrics")
        model_comparison = bundle.get("model_comparison", [])
        residuals_summary = bundle.get("residuals_summary")
        residual_histogram = bundle.get("residual_histogram", [])
        data_quality = bundle.get("data_quality")

    return {
        "model_name": meta.model_name,
        "version": meta.version,
        "trained_at": meta.trained_at,
        "target_variable": meta.target_variable,
        "train_samples": meta.train_samples,
        "test_samples": meta.test_samples,
        "metrics": metrics,
        "cv_metrics": cv_metrics,
        "model_comparison": model_comparison,
        "pm25_metrics": pm25_metrics,
        "pm10_metrics": pm10_metrics,
        "pollutant_metrics": pollutant_metrics,
        "features_used": features,
        "feature_importances": feature_importances,
        "residuals_summary": residuals_summary,
        "residual_histogram": residual_histogram,
        "data_quality": data_quality,
        "actual_vs_predicted_sample": sample_points,
        "is_active": meta.is_active
    }


@router.get("/models/comparison", tags=["Machine Learning"])
def get_model_comparison(db: Session = Depends(get_db)):
    """Return benchmark comparisons across HistGradientBoosting, RandomForest, ExtraTrees, and Ridge."""
    bundle = get_latest_model_bundle(db)
    if not bundle:
        raise HTTPException(status_code=404, detail="No active trained model found.")
    return {
        "active_version": bundle.get("version"),
        "active_model": bundle.get("model_type"),
        "cv_metrics": bundle.get("cv_metrics"),
        "models": bundle.get("model_comparison", []),
        "pollutant_metrics": bundle.get("pollutant_metrics", {}),
    }


@router.get("/models/versions", tags=["Machine Learning"])
def get_model_versions(db: Session = Depends(get_db)):
    """List all trained ML model versions with validation metrics."""
    versions = list_model_versions(db)
    return {"total": len(versions), "versions": versions}


@router.post("/models/activate/{version}", tags=["Machine Learning"])
def activate_model_version_endpoint(version: str, db: Session = Depends(get_db)):
    """Activate a specific saved ML model version for serving forecasts."""
    try:
        return activate_model_version(db, version)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

# 10. Alerts Center
@router.get("/alerts", response_model=AlertSummary, tags=["Alerts"])
def get_alerts(
    city_name: Optional[str] = None,
    station_id: Optional[int] = None,
    severity: Optional[str] = None,
    is_acknowledged: Optional[bool] = None,
    is_read: Optional[bool] = None,
    include_dismissed: bool = False,
    limit: int = 50,
    db: Session = Depends(get_db)
):
    alerts = get_alerts_list(
        db=db,
        station_id=station_id,
        city_name=city_name,
        severity=severity,
        is_acknowledged=is_acknowledged,
        is_read=is_read,
        include_dismissed=include_dismissed,
        limit=limit
    )

    active_filter = (AlertRecord.is_dismissed == False) | (AlertRecord.is_dismissed == None)
    unread_count = (
        db.query(AlertRecord)
        .filter(active_filter, (AlertRecord.is_read == False) | (AlertRecord.is_read == None))
        .count()
    )
    critical_count = (
        db.query(AlertRecord)
        .filter(active_filter, AlertRecord.severity == "Critical", AlertRecord.is_acknowledged == False)
        .count()
    )
    warning_count = (
        db.query(AlertRecord)
        .filter(active_filter, AlertRecord.severity == "Warning", AlertRecord.is_acknowledged == False)
        .count()
    )

    return AlertSummary(
        total_unread=unread_count,
        critical_count=critical_count,
        warning_count=warning_count,
        recent_alerts=[AlertItem.model_validate(a) for a in alerts]
    )

@router.patch("/alerts/{alert_id}/acknowledge", response_model=AlertItem, tags=["Alerts"])
def acknowledge_alert_endpoint(alert_id: int, db: Session = Depends(get_db)):
    alert = acknowledge_alert(db=db, alert_id=alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert record not found.")
    api_cache.invalidate("current_aq:")
    return AlertItem.model_validate(alert)


@router.patch("/alerts/{alert_id}/read", response_model=AlertItem, tags=["Alerts"])
def mark_alert_read_endpoint(alert_id: int, db: Session = Depends(get_db)):
    alert = mark_alert_read(db=db, alert_id=alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert record not found.")
    return AlertItem.model_validate(alert)


@router.patch("/alerts/{alert_id}/dismiss", response_model=AlertItem, tags=["Alerts"])
def dismiss_alert_endpoint(alert_id: int, db: Session = Depends(get_db)):
    alert = dismiss_alert(db=db, alert_id=alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert record not found.")
    api_cache.invalidate("current_aq:")
    return AlertItem.model_validate(alert)


@router.post("/alerts/mark-all-read", tags=["Alerts"])
def mark_all_alerts_read_endpoint(db: Session = Depends(get_db)):
    updated = mark_all_alerts_read(db)
    return {"marked_read": updated}


@router.get("/alerts/notification-status", tags=["Alerts"])
def get_notification_status():
    """Return honest configuration status for optional SMTP email alert notifications."""
    return get_email_service_status()


@router.get("/alerts/rules", response_model=List[AlertRuleResponse], tags=["Alerts"])
def get_alert_rules(db: Session = Depends(get_db)):
    """List all user-configured pollution threshold alert rules."""
    return [AlertRuleResponse.model_validate(r) for r in list_alert_rules(db)]


@router.post("/alerts/rules", response_model=AlertRuleResponse, status_code=201, tags=["Alerts"])
def create_alert_rule_endpoint(req: AlertRuleCreate, db: Session = Depends(get_db)):
    """Create a configurable pollution alert threshold rule."""
    rule = create_alert_rule(
        db=db,
        name=req.name,
        pollutant=req.pollutant,
        threshold=req.threshold,
        severity=req.severity,
        city_name=req.city_name,
    )
    return AlertRuleResponse.model_validate(rule)


@router.delete("/alerts/rules/{rule_id}", tags=["Alerts"])
def delete_alert_rule_endpoint(rule_id: int, db: Session = Depends(get_db)):
    """Delete a configured pollution alert rule."""
    if not delete_alert_rule(db, rule_id):
        raise HTTPException(status_code=404, detail="Alert rule not found.")
    return {"deleted": True, "id": rule_id}


@router.post("/alerts/evaluate", tags=["Alerts"])
def evaluate_alert_rules_endpoint(db: Session = Depends(get_db)):
    """Evaluate all active alert rules against latest station readings."""
    res = evaluate_alert_rules(db)
    api_cache.invalidate("current_aq:")
    return res

# 11. Interactive Map Stations Endpoint
@router.get("/map/stations", response_model=MapStationListResponse, tags=["Map Visualization"])
def get_map_stations(city_name: Optional[str] = None, db: Session = Depends(get_db)):
    cache_key = f"map_stations:{city_name or 'all'}"
    cached = api_cache.get(cache_key)
    if cached is not None:
        return cached

    query = db.query(Station).filter(Station.is_active == True)
    if city_name:
        query = query.join(City).filter(City.name.ilike(f"%{city_name}%"))

    stations = query.all()
    latest_map = _get_latest_observations_map(db, [st.id for st in stations])
    map_items: List[StationMapItem] = []
    city_centers: Dict[str, Dict[str, float]] = {
        "Delhi": {"lat": 28.6139, "lng": 77.2090},
        "Lucknow": {"lat": 26.8467, "lng": 80.9462},
        "Prayagraj": {"lat": 25.4358, "lng": 81.8463},
        "Kanpur": {"lat": 26.4499, "lng": 80.3319},
        "Varanasi": {"lat": 25.3176, "lng": 82.9739},
        "Mumbai": {"lat": 19.0760, "lng": 72.8777},
        "Bengaluru": {"lat": 12.9716, "lng": 77.5946},
        "Kolkata": {"lat": 22.5726, "lng": 88.3639},
        "Hyderabad": {"lat": 17.3850, "lng": 78.4867},
        "Ahmedabad": {"lat": 23.0225, "lng": 72.5714},
        "Jaipur": {"lat": 26.9124, "lng": 75.7873},
        "Patna": {"lat": 25.5941, "lng": 85.1376},
        "Agra": {"lat": 27.1767, "lng": 78.0081},
        "Pune": {"lat": 18.5204, "lng": 73.8567},
        "Chandigarh": {"lat": 30.7333, "lng": 76.7794},
    }

    for st in stations:
        latest = latest_map.get(st.id)

        if latest:
            map_items.append(
                StationMapItem(
                    id=st.id,
                    name=st.name,
                    code=st.code,
                    city=st.city.name if st.city else "Unknown",
                    latitude=st.latitude,
                    longitude=st.longitude,
                    latest_aqi=latest.aqi,
                    category=latest.aqi_category,
                    dominant_pollutant=latest.primary_pollutant or "pm25",
                    pm25=latest.pm25,
                    pm10=latest.pm10,
                    no2=latest.no2,
                    temperature=latest.temperature,
                    last_updated=latest.timestamp
                )
            )

    result = MapStationListResponse(
        stations=map_items,
        city_centers=city_centers
    )
    api_cache.set(cache_key, result, ttl=30.0)
    return result

# 12. Live User Location & Global Coordinates Air Quality
@router.get("/live-location/air-quality", tags=["Live Location & Global GIS"])
async def get_live_location_air_quality(
    latitude: float = Query(..., description="Target Latitude (-90 to 90)"),
    longitude: float = Query(..., description="Target Longitude (-180 to 180)"),
    city_name: Optional[str] = Query(None, description="Optional city or landmark name")
):
    from app.services.live_atmospheric_service import fetch_live_atmospheric_data
    data = await fetch_live_atmospheric_data(lat=latitude, lng=longitude, city_name=city_name)
    return data

# 13. Location Search & Geocoding Autocomplete
@router.get("/live-location/search", tags=["Live Location & Global GIS"])
async def search_locations(
    query: str = Query(..., min_length=2, description="City name or address query")
):
    from app.services.live_atmospheric_service import search_geocoding_locations
    results = await search_geocoding_locations(query=query)
    return results

# 13b. Reverse Geocoding for Exact Coordinates & Street Name
@router.get("/live-location/reverse", tags=["Live Location & Global GIS"])
async def reverse_geocode_location(
    latitude: float = Query(..., description="Target Latitude (-90 to 90)"),
    longitude: float = Query(..., description="Target Longitude (-180 to 180)")
):
    from app.services.live_atmospheric_service import reverse_geocode_coordinates
    return await reverse_geocode_coordinates(lat=latitude, lng=longitude)

# 14. 3D Earth Globe Coordinates & Global AQI Points
@router.get("/globe/points", tags=["3D Visualization"])
def get_globe_points():
    from app.services.live_atmospheric_service import get_global_earth_points
    return get_global_earth_points()

# 15. AI Environmental Insights & Health Advisor
@router.get("/ai/insights", tags=["AI Intelligence"])
async def get_ai_insights(
    location_name: str = Query("Current Location"),
    aqi: float = Query(..., ge=0, le=1000),
    category: str = Query("Moderate"),
    dominant_pollutant: str = Query("PM2.5"),
    pm25: Optional[float] = Query(None),
    pm10: Optional[float] = Query(None),
    no2: Optional[float] = Query(None),
    temperature: Optional[float] = Query(None),
    humidity: Optional[float] = Query(None),
    wind_speed: Optional[float] = Query(None)
):
    from app.services.ai_insights_service import generate_environmental_ai_insights
    insights = generate_environmental_ai_insights(
        location_name=location_name,
        aqi=aqi,
        category=category,
        dominant_pollutant=dominant_pollutant,
        pm25=pm25,
        pm10=pm10,
        no2=no2,
        temp=temperature,
        humidity=humidity,
        wind_speed=wind_speed
    )
    return insights

# 16. Street View Metadata & Panoramic Location Info
@router.get("/streetview/metadata", tags=["Street View"])
def get_streetview_metadata(
    latitude: float = Query(...),
    longitude: float = Query(...),
    city_name: Optional[str] = Query(None)
):
    api_key = os.getenv("GOOGLE_MAPS_API_KEY", "")
    has_google_key = bool(api_key and api_key != "YOUR_GOOGLE_MAPS_API_KEY")
    
    # Generate Google Street View Embed URL if key exists, else OpenStreetMap / Mapillary compatible link
    if has_google_key:
        embed_url = f"https://www.google.com/maps/embed/v1/streetview?key={api_key}&location={latitude},{longitude}&heading=210&pitch=10&fov=80"
    else:
        # Authorized fallback preview frame using Google Maps public Street View coordinate locator
        embed_url = f"https://maps.google.com/maps?q={latitude},{longitude}&layer=c&cbll={latitude},{longitude}&cbp=11,0,0,0,0&output=svembed"

    return {
        "latitude": latitude,
        "longitude": longitude,
        "city_name": city_name or "Selected Location",
        "has_custom_key": has_google_key,
        "embed_url": embed_url,
        "external_link": f"https://www.google.com/maps/@?api=1&map_action=pano&viewpoint={latitude},{longitude}"
    }

# 17. India Geographic Directory & State Explorer
@router.get("/locations/states", tags=["India Location Explorer"])
def get_states():
    """Return all 36 Indian states and Union Territories with summary statistics."""
    return {"states": get_state_summary()}


@router.get("/locations/states/{state_name}/cities", tags=["India Location Explorer"])
def get_cities_by_state(state_name: str):
    """Return all cities for a given Indian state with real-time station availability."""
    cities = get_cities_for_state(state_name)
    if not cities:
        raise HTTPException(status_code=404, detail=f"State '{state_name}' not found or has no city records.")
    return {"state": state_name, "cities": cities, "total": len(cities)}


@router.get("/locations/india/search", tags=["India Location Explorer"])
def search_india_cities(
    q: str = Query(..., min_length=2, description="City or district name to search"),
    limit: int = Query(20, ge=1, le=50)
):
    """Search all Indian cities and districts by keyword."""
    results = search_cities_india(q, limit=limit)
    return {"query": q, "results": results, "count": len(results)}


@router.get("/locations/india/all-states", tags=["India Location Explorer"])
def list_all_states():
    """Return sorted array of all 36 Indian states and Union Territories."""
    states = get_all_states()
    return {"states": states, "count": len(states)}


# 18. Evidence-Based Health Guidance & Outdoor Activity Planner
@router.get("/health-recommendations", tags=["Health & Environmental Guidance"])
def get_environmental_health_guidance(
    aqi: float = Query(..., ge=0, le=500, description="Current AQI value"),
    category: str = Query("Moderate", description="AQI category"),
    dominant_pollutant: str = Query("pm25", description="Primary pollutant driving AQI"),
    temperature: Optional[float] = Query(None, description="Temperature in Celsius"),
    humidity: Optional[float] = Query(None, description="Relative humidity %"),
    wind_speed: Optional[float] = Query(None, description="Wind speed in km/h"),
    station_id: Optional[int] = Query(None, description="Optional station ID to compute best outdoor windows from ML forecast"),
    db: Session = Depends(get_db),
):
    """
    Generate evidence-based health recommendations, outdoor activity guidance,
    and vulnerable group advisories according to CPCB NAQI thresholds.
    """
    forecast_points = None
    if station_id is not None:
        try:
            fc = generate_forecast(station_id=station_id, horizon_hours=24, db=db)
            forecast_points = fc.get("forecasts", [])
        except Exception:
            forecast_points = None

    return get_health_recommendations(
        aqi=aqi,
        category=category,
        dominant_pollutant=dominant_pollutant,
        temperature=temperature,
        humidity=humidity,
        wind_speed=wind_speed,
        forecast_points=forecast_points,
    )


@router.get("/air-quality/compare/history", tags=["Air Quality"])
def compare_locations_history(
    cities: str = Query(..., description="Comma-separated city names (max 5)"),
    aggregation: str = Query("daily", pattern="^(hourly|daily|weekly|monthly)$"),
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    db: Session = Depends(get_db),
):
    """Compare aligned historical AQI and PM2.5 trends across multiple cities."""
    city_list = [c.strip() for c in cities.split(",") if c.strip()][:5]
    if not city_list:
        raise HTTPException(status_code=400, detail="Provide at least one city name.")
    return compare_cities_history(
        db=db,
        city_names=city_list,
        aggregation=aggregation,
        start_date=start_date,
        end_date=end_date,
    )


# 19. Multi-City Air Quality Comparison
@router.get("/air-quality/compare", tags=["Air Quality"])
def compare_locations_air_quality(
    cities: str = Query(..., description="Comma-separated city names to compare (max 5)"),
    db: Session = Depends(get_db)
):
    """
    Compare current air quality, pollutants, and CPCB category across multiple Indian cities.
    """
    city_list = [c.strip() for c in cities.split(",") if c.strip()][:5]
    if not city_list:
        raise HTTPException(status_code=400, detail="Provide at least one city name.")

    results = []
    for city_name in city_list:
        stations = db.query(Station).join(City).filter(
            City.name.ilike(f"%{city_name}%"),
            Station.is_active == True
        ).all()
        if not stations:
            results.append({"city": city_name, "available": False, "error": "No continuous monitoring data available"})
            continue

        latest_map = _get_latest_observations_map(db, [st.id for st in stations])
        city_readings = []
        for st in stations:
            latest = latest_map.get(st.id)
            if latest:
                city_readings.append({
                    "station": st.name,
                    "aqi": latest.aqi,
                    "pm25": latest.pm25,
                    "pm10": latest.pm10,
                    "no2": latest.no2,
                    "so2": latest.so2,
                    "co": latest.co,
                    "o3": latest.o3,
                    "temperature": latest.temperature,
                    "humidity": latest.humidity,
                    "wind_speed": latest.wind_speed,
                    "primary_pollutant": latest.primary_pollutant,
                    "category": get_aqi_category(latest.aqi),
                    "timestamp": latest.timestamp.isoformat() if latest.timestamp else None,
                })

        if city_readings:
            avg_aqi = sum(r["aqi"] for r in city_readings) / len(city_readings)
            def _avg_field(field: str):
                vals = [r[field] for r in city_readings if r.get(field) is not None]
                return round(sum(vals) / len(vals), 1) if vals else None

            results.append({
                "city": city_name,
                "available": True,
                "station_count": len(city_readings),
                "average_aqi": round(avg_aqi, 1),
                "avg_pm25": _avg_field("pm25"),
                "avg_pm10": _avg_field("pm10"),
                "avg_no2": _avg_field("no2"),
                "avg_so2": _avg_field("so2"),
                "avg_co": _avg_field("co"),
                "avg_o3": _avg_field("o3"),
                "avg_temperature": _avg_field("temperature"),
                "avg_humidity": _avg_field("humidity"),
                "category": get_aqi_category(avg_aqi),
                "stations": city_readings,
            })
        else:
            results.append({"city": city_name, "available": False, "error": "No recent observations recorded"})

    return {"comparison": results, "timestamp": datetime.utcnow().isoformat()}


# 20. Nearby Monitoring Radar
@router.get("/air-quality/nearby", tags=["Air Quality"])
def get_nearby_stations(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    radius_km: float = Query(100.0, ge=1, le=1000),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db)
):
    """
    Find monitoring stations within a radial distance using Great-Circle Haversine calculation.
    """
    import math

    def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
        R = 6371.0
        phi1, phi2 = math.radians(lat1), math.radians(lat2)
        dphi = math.radians(lat2 - lat1)
        dlambda = math.radians(lng2 - lng1)
        a = math.sin(dphi / 2)**2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2)**2
        return 2 * R * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    all_stations = db.query(Station).filter(Station.is_active == True).all()
    latest_map = _get_latest_observations_map(db, [st.id for st in all_stations])
    nearby = []
    for st in all_stations:
        if st.latitude is None or st.longitude is None:
            continue
        dist = haversine_km(latitude, longitude, st.latitude, st.longitude)
        if dist <= radius_km:
            latest = latest_map.get(st.id)
            nearby.append({
                "station_id": st.id,
                "station_name": st.name,
                "city": st.city.name if st.city else "Unknown",
                "latitude": st.latitude,
                "longitude": st.longitude,
                "distance_km": round(dist, 1),
                "aqi": latest.aqi if latest else None,
                "category": get_aqi_category(latest.aqi) if latest else None,
                "pm25": latest.pm25 if latest else None,
                "pm10": latest.pm10 if latest else None,
                "timestamp": latest.timestamp.isoformat() if latest and latest.timestamp else None,
            })

    nearby.sort(key=lambda x: x["distance_km"])
    return {
        "latitude": latitude,
        "longitude": longitude,
        "radius_km": radius_km,
        "stations": nearby[:limit],
        "total_found": len(nearby),
    }


# 21. India Pollution Scoreboard
@router.get("/scoreboard", tags=["Analytics"])
def get_india_pollution_scoreboard(
    limit: int = Query(10, ge=1, le=50),
    sort_by: str = Query("worst", pattern="^(worst|best)$"),
    db: Session = Depends(get_db)
):
    """
    India Pollution Scoreboard: Ranking Indian cities by verified current ambient AQI.
    """
    cache_key = f"scoreboard:{sort_by}:{limit}"
    cached = api_cache.get(cache_key)
    if cached is not None:
        return cached

    cities_db = db.query(City).all()
    all_station_ids = [s.id for c in cities_db for s in c.stations if s.is_active]
    latest_map = _get_latest_observations_map(db, all_station_ids)
    city_scores = []

    for city in cities_db:
        active_stations = [s for s in city.stations if s.is_active]
        if not active_stations:
            continue
        readings = []
        for st in active_stations:
            latest = latest_map.get(st.id)
            if latest:
                readings.append(latest.aqi)
        if readings:
            avg_aqi = sum(readings) / len(readings)
            city_scores.append({
                "city": city.name,
                "state": city.state,
                "average_aqi": round(avg_aqi, 1),
                "category": get_aqi_category(avg_aqi),
                "station_count": len(readings),
                "latitude": city.latitude,
                "longitude": city.longitude,
                "data_coverage": "CPCB CAAQMS Station Network",
            })

    city_scores.sort(key=lambda x: x["average_aqi"], reverse=(sort_by == "worst"))
    result = {
        "scoreboard": city_scores[:limit],
        "sort_by": sort_by,
        "timestamp": datetime.utcnow().isoformat(),
        "methodology": "Composite average of CAAQMS station telemetry across municipal boundary",
        "note": "Exclusively verified continuous monitoring stations are ranked.",
    }
    api_cache.set(cache_key, result, ttl=30.0)
    return result


# 22. Atmospheric Boundary Layer & Thermal Inversion Analysis
@router.get("/atmospheric/inversion", tags=["Atmospheric Dynamics"])
def get_atmospheric_inversion_analysis(
    temperature: float = Query(28.0, description="Surface temperature in Celsius"),
    humidity: float = Query(60.0, description="Relative humidity %"),
    wind_speed: float = Query(8.5, description="Wind speed in km/h"),
    hour: Optional[int] = Query(None, ge=0, le=23, description="Hour of day (0-23 UTC)")
):
    """
    Computes Planetary Boundary Layer Height (PBLH), Ventilation Index (Vi),
    and nocturnal smog inversion risk based on CPCB / IMD guidelines.
    """
    return calculate_boundary_layer_dynamics(
        temperature=temperature,
        humidity=humidity,
        wind_speed_kmh=wind_speed,
        hour_of_day=hour
    )


# 23. Travel Air Guard - Inter-City Route Environmental Exposure
@router.get("/travel/route-analysis", tags=["Travel Air Guard"])
def get_travel_route_analysis(
    origin: Optional[str] = Query(None, description="Origin / departure city name"),
    destination: Optional[str] = Query(None, description="Destination arrival city name"),
    origin_city: Optional[str] = Query(None, description="Alternative origin parameter"),
    destination_city: Optional[str] = Query(None, description="Alternative destination parameter"),
    db: Session = Depends(get_db)
):
    """
    Computes comparative respiratory exposure deltas, transit mode cabin filtration tips,
    optimal travel departure windows, and packing essentials between two Indian cities.
    """
    from_city = origin or origin_city or "Bengaluru"
    to_city = destination or destination_city or "Delhi"
    try:
        return analyze_travel_route(
            db=db,
            origin_city_name=from_city,
            destination_city_name=to_city
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


# 24. Prediction History
@router.get("/predictions/history", tags=["Forecasting"])
def get_prediction_history(
    station_id: int = Query(..., description="Monitoring Station ID"),
    limit: int = Query(48, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """Retrieve persisted ML forecast records for historical vs predicted auditing."""
    records = (
        db.query(ForecastRecord)
        .filter(ForecastRecord.station_id == station_id)
        .order_by(ForecastRecord.generated_at.desc(), ForecastRecord.horizon_hours.asc())
        .limit(limit)
        .all()
    )
    return {
        "station_id": station_id,
        "count": len(records),
        "records": [
            {
                "id": r.id,
                "generated_at": r.generated_at.isoformat(),
                "target_time": r.forecast_target_time.isoformat(),
                "horizon_hours": r.horizon_hours,
                "predicted_aqi": r.predicted_aqi,
                "predicted_category": r.predicted_category,
                "confidence_lower": r.confidence_lower,
                "confidence_upper": r.confidence_upper,
                "predicted_pm25": r.predicted_pm25,
                "predicted_pm10": r.predicted_pm10,
                "model_version": r.model_version,
            }
            for r in records
        ],
    }


# 25. Pollution Hotspot Detection & Identification
@router.get("/analytics/hotspots", tags=["Analytics"])
def get_pollution_hotspots(
    threshold_aqi: float = Query(150.0, ge=50, le=450),
    limit: int = Query(15, ge=1, le=50),
    db: Session = Depends(get_db),
):
    """Detect and rank active pollution hotspots across monitoring stations."""
    cache_key = f"hotspots:{threshold_aqi}:{limit}"
    cached = api_cache.get(cache_key)
    if cached is not None:
        return cached

    stations = db.query(Station).filter(Station.is_active == True).all()
    latest_map = _get_latest_observations_map(db, [st.id for st in stations])
    hotspots = []

    for st in stations:
        latest = latest_map.get(st.id)
        if not latest or latest.aqi < threshold_aqi:
            continue
        pm25 = latest.pm25 or 0.0
        pm10 = latest.pm10 or 0.0
        severity_score = round(latest.aqi + (pm25 / 60.0) * 25.0 + (pm10 / 100.0) * 15.0, 1)
        hotspots.append({
            "station_id": st.id,
            "station_name": st.name,
            "station_code": st.code,
            "city_name": st.city.name if st.city else "Unknown",
            "state": st.city.state if st.city else "India",
            "latitude": st.latitude,
            "longitude": st.longitude,
            "aqi": round(latest.aqi, 1),
            "aqi_category": latest.aqi_category,
            "primary_pollutant": latest.primary_pollutant,
            "pm25": latest.pm25,
            "pm10": latest.pm10,
            "no2": latest.no2,
            "severity_score": severity_score,
            "timestamp": latest.timestamp.isoformat(),
        })

    hotspots.sort(key=lambda item: item["severity_score"], reverse=True)
    result = {
        "threshold_aqi": threshold_aqi,
        "total_hotspots": len(hotspots),
        "hotspots": hotspots[:limit],
    }
    api_cache.set(cache_key, result, ttl=30.0)
    return result


# 26. Seasonal Pollution Comparison (SQL-level aggregation)
@router.get("/analytics/seasonal", tags=["Analytics"])
def get_seasonal_comparison(
    city_name: Optional[str] = Query(None, description="Optional city filter"),
    db: Session = Depends(get_db),
):
    """Compare air quality across Indian meteorological seasons (Winter, Summer, Monsoon, Post-Monsoon)."""
    cache_key = f"seasonal:{city_name or 'all'}"
    cached = api_cache.get(cache_key)
    if cached is not None:
        return cached

    month_expr = extract("month", AirQualityObservation.timestamp).label("m")
    query = db.query(
        month_expr,
        func.count(AirQualityObservation.id),
        func.avg(AirQualityObservation.aqi),
        func.max(AirQualityObservation.aqi),
        func.avg(AirQualityObservation.pm25),
        func.avg(AirQualityObservation.pm10),
    ).join(Station)
    if city_name:
        query = query.join(City).filter(City.name.ilike(f"%{city_name}%"))
    month_rows = query.group_by(month_expr).all()

    seasons = [
        ("Winter (Dec-Feb)", {12, 1, 2}),
        ("Summer (Mar-May)", {3, 4, 5}),
        ("Monsoon (Jun-Sep)", {6, 7, 8, 9}),
        ("Post-Monsoon (Oct-Nov)", {10, 11}),
    ]
    by_month = {int(r[0]): r for r in month_rows if r[0] is not None}

    comparison = []
    for name, months in seasons:
        total_cnt = 0
        aqi_weighted = 0.0
        max_aqi = None
        pm25_weighted = 0.0
        pm25_cnt = 0
        pm10_weighted = 0.0
        pm10_cnt = 0
        for m in months:
            row = by_month.get(m)
            if not row:
                continue
            cnt = int(row[1] or 0)
            total_cnt += cnt
            if row[2] is not None:
                aqi_weighted += float(row[2]) * cnt
            if row[3] is not None:
                max_aqi = float(row[3]) if max_aqi is None else max(max_aqi, float(row[3]))
            if row[4] is not None:
                pm25_weighted += float(row[4]) * cnt
                pm25_cnt += cnt
            if row[5] is not None:
                pm10_weighted += float(row[5]) * cnt
                pm10_cnt += cnt

        comparison.append({
            "season": name,
            "observations": total_cnt,
            "avg_aqi": round(aqi_weighted / total_cnt, 1) if total_cnt else None,
            "max_aqi": round(max_aqi, 1) if max_aqi is not None else None,
            "avg_pm25": round(pm25_weighted / pm25_cnt, 1) if pm25_cnt else None,
            "avg_pm10": round(pm10_weighted / pm10_cnt, 1) if pm10_cnt else None,
        })

    result = {
        "city": city_name or "All India",
        "seasons": comparison,
    }
    api_cache.set(cache_key, result, ttl=60.0)
    return result


@router.get("/predictions/backtest", tags=["Forecasting"])
def backtest_station_predictions_endpoint(
    station_id: int = Query(..., description="Monitoring Station ID"),
    hours: int = Query(72, ge=12, le=168),
    db: Session = Depends(get_db),
):
    """Evaluate the active ML model on recent historical observations for a station (Actual vs Predicted)."""
    try:
        return backtest_station_predictions(db=db, station_id=station_id, hours=hours)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))


@router.get("/predictions/explain", tags=["Forecasting"])
def explain_station_prediction_endpoint(
    station_id: int = Query(..., description="Monitoring Station ID"),
    db: Session = Depends(get_db),
):
    """Return local Explainable AI drivers for the station's next-step AQI forecast."""
    try:
        fc = generate_forecast(station_id=station_id, horizon_hours=1, db=db)
        return {
            "station_id": fc["station_id"],
            "station_name": fc["station_name"],
            "city_name": fc["city_name"],
            "model_version": fc["model_version"],
            "current_aqi": fc["current_aqi"],
            "next_hour_predicted_aqi": fc["forecasts"][0]["predicted_aqi"] if fc["forecasts"] else None,
            "drivers": fc.get("explainability", []),
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))


@router.get("/analytics/anomalies", tags=["Analytics"])
def get_pollution_anomalies(
    city_name: Optional[str] = Query(None, description="Optional city filter"),
    station_id: Optional[int] = Query(None, description="Optional station filter"),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    z_threshold: float = Query(2.5, ge=1.5, le=5.0),
    limit: int = Query(40, ge=5, le=100),
    db: Session = Depends(get_db),
):
    """Detect abnormal pollution spikes and multi-pollutant anomalies using Z-score and Isolation Forest."""
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=400, detail="start_date must be earlier than or equal to end_date.")
    cache_key = f"anomalies:{city_name or 'all'}:{station_id or 'all'}:{start_date}:{end_date}:{z_threshold}:{limit}"
    cached = api_cache.get(cache_key)
    if cached is not None:
        return cached
    res = detect_pollution_anomalies(
        db=db,
        city_name=city_name,
        station_id=station_id,
        start_date=start_date,
        end_date=end_date,
        z_threshold=z_threshold,
        limit=limit,
    )
    api_cache.set(cache_key, res, ttl=30.0)
    return res


@router.get("/analytics/zone-insights", tags=["Analytics"])
def get_zone_insights_endpoint(
    city_name: Optional[str] = Query(None, description="Optional city filter"),
    db: Session = Depends(get_db),
):
    """Compare Industrial, Traffic & Commercial, and Green & Residential station clusters from DB telemetry."""
    cache_key = f"zone_insights:{city_name or 'all'}"
    cached = api_cache.get(cache_key)
    if cached is not None:
        return cached
    res = get_zone_pollution_insights(db=db, city_name=city_name)
    api_cache.set(cache_key, res, ttl=30.0)
    return res


@router.get("/air-quality/live-city", tags=["Live Location & Global GIS"])
async def get_live_city_atmospheric(
    city_name: str = Query(..., description="Monitored Indian city name"),
    db: Session = Depends(get_db),
):
    """Fetch on-demand Open-Meteo live modeled air quality & weather for a monitored city."""
    city = db.query(City).filter(City.name.ilike(f"%{city_name}%")).first()
    if not city:
        raise HTTPException(status_code=404, detail=f"City '{city_name}' not found.")
    from app.services.live_atmospheric_service import fetch_live_atmospheric_data
    return await fetch_live_atmospheric_data(lat=city.latitude, lng=city.longitude, city_name=city.name)


@router.get("/predictions/audit", tags=["Forecasting"])
def audit_station_predictions(
    station_id: int = Query(..., description="Monitoring Station ID"),
    limit: int = Query(48, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """Compare persisted ML predictions against actual observations at matching timestamps."""
    return audit_forecasts_vs_actuals(db=db, station_id=station_id, limit=limit)


@router.get("/analytics/states", tags=["Analytics"])
def get_state_wise_analytics(db: Session = Depends(get_db)):
    """Aggregate latest station telemetry into state-wise pollution comparisons across India."""
    cache_key = "state_analytics"
    cached = api_cache.get(cache_key)
    if cached is not None:
        return cached
    result = get_state_analytics(db)
    api_cache.set(cache_key, result, ttl=30.0)
    return result


# 27. Environmental Compliance Report Export (CSV & PDF)
@router.get("/reports/export", tags=["Data Integration"])
def export_environmental_report(
    city_name: Optional[str] = Query("Delhi", description="Target city"),
    report_type: str = Query("executive", description="executive, hourly, daily, compliance"),
    format: str = Query("csv", pattern="^(csv|pdf)$", description="Export format: csv or pdf"),
    start_date: Optional[datetime] = Query(None, description="Optional start date filter"),
    end_date: Optional[datetime] = Query(None, description="Optional end date filter"),
    cities: Optional[str] = Query(None, description="Optional comma-separated cities for comparison section"),
    db: Session = Depends(get_db),
):
    """Export real historical AQI & pollutant telemetry in CSV or PDF format with optional date range & comparison."""
    aggregation = "hourly" if report_type == "hourly" else "daily"
    target_city = city_name if city_name and city_name != "All" else None
    analytics = get_historical_analytics(
        db=db,
        city_name=target_city,
        start_date=start_date,
        end_date=end_date,
        aggregation=aggregation,
    )
    trend_data = analytics.get("trend_data", [])
    summary_stats = analytics.get("summary_statistics", {})
    compliance_summary = analytics.get("compliance_summary")
    trend_summary = analytics.get("trend_summary")
    data_sources = analytics.get("data_sources")

    date_range_label = None
    if start_date or end_date:
        s_txt = start_date.strftime("%Y-%m-%d") if start_date else "Earliest"
        e_txt = end_date.strftime("%Y-%m-%d") if end_date else "Latest"
        date_range_label = f"{s_txt} to {e_txt}"

    city_comparisons = None
    if cities:
        cmp_list = [c.strip() for c in cities.split(",") if c.strip()][:5]
        if cmp_list:
            cmp_rows = []
            for cname in cmp_list:
                sts = db.query(Station).join(City).filter(City.name.ilike(f"%{cname}%"), Station.is_active == True).all()
                if not sts:
                    continue
                lmap = _get_latest_observations_map(db, [s.id for s in sts])
                obs_list = [lmap[s.id] for s in sts if s.id in lmap]
                if not obs_list:
                    continue
                avg_a = sum(o.aqi for o in obs_list) / len(obs_list)
                def _af(field):
                    vs = [getattr(o, field) for o in obs_list if getattr(o, field) is not None]
                    return round(sum(vs) / len(vs), 1) if vs else None
                cmp_rows.append({
                    "city": sts[0].city.name if sts[0].city else cname,
                    "state": sts[0].city.state if sts[0].city else "",
                    "average_aqi": round(avg_a, 1),
                    "avg_pm25": _af("pm25"),
                    "avg_pm10": _af("pm10"),
                    "avg_no2": _af("no2"),
                    "category": get_aqi_category(avg_a),
                })
            city_comparisons = cmp_rows or None

    safe_city = (city_name or "All_India").replace(" ", "_")

    if format == "pdf":
        pdf_bytes = build_environmental_pdf(
            city_name=city_name or "All India",
            report_type=report_type,
            summary_stats=summary_stats,
            trend_data=trend_data,
            date_range_label=date_range_label,
            compliance_summary=compliance_summary,
            trend_summary=trend_summary,
            city_comparisons=city_comparisons,
            data_sources=data_sources,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=AirGuard_{safe_city}_{report_type}_report.pdf"},
        )

    csv_text = build_environmental_csv(
        city_name=city_name or "All India",
        report_type=report_type,
        trend_data=trend_data,
        city_comparisons=city_comparisons,
    )
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=AirGuard_{safe_city}_{report_type}_report.csv"},
    )



