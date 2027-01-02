"""
Travel Air Guard - Inter-City Environmental Route & Exposure Analysis Service.
Calculates exposure deltas between departure and destination cities with transit advisories.
"""
from typing import Dict, Any, Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.models import City, Station, AirQualityObservation
from app.services.aqi_calculator import get_aqi_category


def analyze_travel_route(
    db: Session,
    origin_city_name: str,
    destination_city_name: str
) -> Dict[str, Any]:
    """
    Computes comparative exposure metrics and travel guidance between two monitored cities.
    """
    def get_city_metrics(city_name: str):
        city = db.query(City).filter(City.name.ilike(f"%{city_name}%")).first()
        if not city:
            return None

        stations = [s for s in city.stations if s.is_active]
        if not stations:
            return None

        st_ids = [s.id for s in stations]
        subq = (
            db.query(
                AirQualityObservation.station_id,
                func.max(AirQualityObservation.timestamp).label("max_ts"),
            )
            .filter(AirQualityObservation.station_id.in_(st_ids))
            .group_by(AirQualityObservation.station_id)
            .subquery()
        )
        readings = (
            db.query(AirQualityObservation)
            .join(
                subq,
                (AirQualityObservation.station_id == subq.c.station_id)
                & (AirQualityObservation.timestamp == subq.c.max_ts),
            )
            .all()
        )

        if not readings:
            return None

        avg_aqi = round(sum(r.aqi for r in readings) / len(readings), 1)
        pm25_vals = [r.pm25 for r in readings if r.pm25 is not None]
        pm10_vals = [r.pm10 for r in readings if r.pm10 is not None]
        avg_pm25 = round(sum(pm25_vals) / len(pm25_vals), 1) if pm25_vals else None
        avg_pm10 = round(sum(pm10_vals) / len(pm10_vals), 1) if pm10_vals else None
        dominant = readings[0].primary_pollutant or "pm25"

        return {
            "city": city.name,
            "state": city.state,
            "aqi": avg_aqi,
            "category": get_aqi_category(avg_aqi),
            "pm25": avg_pm25,
            "pm10": avg_pm10,
            "dominant_pollutant": dominant.upper(),
            "station_count": len(readings),
            "data_source": readings[0].data_source or "sample_dataset",
        }

    origin = get_city_metrics(origin_city_name)
    if origin is None:
        raise ValueError(f"No monitoring data available for origin city '{origin_city_name}'.")

    destination = get_city_metrics(destination_city_name)
    if destination is None:
        raise ValueError(f"No monitoring data available for destination city '{destination_city_name}'.")

    # Exposure Delta Calculation
    aqi_delta = round(destination["aqi"] - origin["aqi"], 1)
    if origin["aqi"] > 0:
        percent_change = round(((destination["aqi"] - origin["aqi"]) / origin["aqi"]) * 100, 1)
    else:
        percent_change = 0.0

    if aqi_delta > 50:
        verdict = "Severe Pollution Escalation"
        verdict_color = "#ef4444"
        risk_level = "High"
    elif aqi_delta > 15:
        verdict = "Moderate Exposure Increase"
        verdict_color = "#f59e0b"
        risk_level = "Moderate"
    elif aqi_delta < -15:
        verdict = "Significant Air Quality Relief"
        verdict_color = "#10b981"
        risk_level = "Low"
    else:
        verdict = "Comparable Atmospheric Quality"
        verdict_color = "#06b6d4"
        risk_level = "Neutral"

    # Transit modes guidance
    transit_modes = [
        {
            "mode": "Commercial Flight",
            "icon": "plane",
            "cabin_air_note": "Commercial aircraft utilize hospital-grade HEPA filters exchanging air 20-30 times per hour. In-flight air is clean.",
            "advisory": f"Put on an N95 mask before deplaning at {destination['city']} airport terminal."
        },
        {
            "mode": "Inter-City Rail (Train)",
            "icon": "train",
            "cabin_air_note": "AC Coaches maintain partial recirculated filtration; Non-AC sleeper coaches allow direct particulate ingress.",
            "advisory": "Choose AC tier when traveling through dense industrial or agricultural burning corridors."
        },
        {
            "mode": "Highway / Road Travel",
            "icon": "car",
            "cabin_air_note": "Vehicle cabins can concentrate roadside diesel soot by 4-6x if windows remain open in slow traffic.",
            "advisory": "Activate internal cabin air recirculation mode and replace cabin pollen/HEPA filters."
        }
    ]

    packing_checklist = [
        {"item": "Certified N95 / FFP2 Respirators (x5)", "essential": destination["aqi"] > 150},
        {"item": "Saline Nasal Irrigation Spray", "essential": destination["aqi"] > 200},
        {"item": "Lubricating Ophthalmic Eye Drops", "essential": destination["aqi"] > 200},
        {"item": "Rescue Inhaler (Salbutamol) for asthmatics", "essential": True},
        {"item": "Portable Travel HEPA Air Purifier for Hotel", "essential": destination["aqi"] > 250},
        {"item": "Electrolyte Rehydration Packets", "essential": False}
    ]

    return {
        "origin": origin,
        "destination": destination,
        "exposure_delta_aqi": aqi_delta,
        "exposure_delta_percent": percent_change,
        "trip_verdict": verdict,
        "verdict_color": verdict_color,
        "risk_level": risk_level,
        "optimal_arrival_window": "12:00 PM – 4:00 PM (Afternoon boundary layer expansion minimizes ground smog)",
        "suboptimal_arrival_window": "6:00 AM – 9:30 AM (Morning nocturnal thermal inversion traps vehicle emissions)",
        "transit_modes": transit_modes,
        "packing_checklist": packing_checklist,
        "summary_statement": f"Traveling from {origin['city']} ({origin['category']}) to {destination['city']} ({destination['category']}) results in a {abs(percent_change):.0f}% {'increase' if percent_change >= 0 else 'decrease'} in ambient respiratory exposure."
    }
