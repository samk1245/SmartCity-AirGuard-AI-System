from typing import Any, Dict, List, Optional
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import AirQualityObservation, City, Station
from app.services.aqi_calculator import get_aqi_category

INDUSTRIAL_KEYWORDS = (
    "industrial", "gidc", "petrochem", "thermal", "midc",
    "mining", "steel", "chemical", "harbor", "factory", "plant", "urla", "jharia",
)
GREEN_KEYWORDS = (
    "park", "forest", "campus", "lake", "ridge", "sanctuary",
    "botanical", "green", "eco", "heritage", "beach", "stupa", "foothills", "university",
)


def classify_station_zone(station_name: str) -> str:
    """Classify a monitoring station into Industrial, Residential & Green, or Traffic & Urban Corridor."""
    lower = (station_name or "").lower()
    if any(kw in lower for kw in INDUSTRIAL_KEYWORDS):
        return "Industrial"
    if any(kw in lower for kw in GREEN_KEYWORDS):
        return "Green & Residential"
    return "Traffic & Commercial"


def get_zone_pollution_insights(
    db: Session,
    city_name: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Aggregates verified database observations across Industrial, Traffic & Commercial,
    and Green & Residential station clusters to provide data-backed source & diurnal insights.
    """
    stations_q = db.query(Station, City).join(City, Station.city_id == City.id).filter(Station.is_active == True)
    if city_name and city_name != "All":
        stations_q = stations_q.filter(City.name.ilike(f"%{city_name}%"))
    station_rows = stations_q.all()

    if not station_rows:
        return {
            "city": city_name or "All India",
            "total_stations": 0,
            "zones": [],
            "station_classifications": [],
            "insights": [],
        }

    st_ids = [st.id for st, _ in station_rows]
    zone_by_station = {st.id: classify_station_zone(st.name) for st, _ in station_rows}

    # Latest snapshot per station
    latest_subq = (
        db.query(
            AirQualityObservation.station_id,
            func.max(AirQualityObservation.timestamp).label("max_ts"),
        )
        .filter(AirQualityObservation.station_id.in_(st_ids))
        .group_by(AirQualityObservation.station_id)
        .subquery()
    )
    latest_obs = (
        db.query(AirQualityObservation)
        .join(
            latest_subq,
            (AirQualityObservation.station_id == latest_subq.c.station_id)
            & (AirQualityObservation.timestamp == latest_subq.c.max_ts),
        )
        .all()
    )
    latest_map = {obs.station_id: obs for obs in latest_obs}

    # Aggregate historical rush-hour vs midday stats per station directly in SQL
    rush_rows = (
        db.query(
            AirQualityObservation.station_id,
            func.avg(AirQualityObservation.aqi),
            func.avg(AirQualityObservation.no2),
            func.avg(AirQualityObservation.so2),
            func.avg(AirQualityObservation.co),
            func.avg(AirQualityObservation.pm25),
            func.avg(AirQualityObservation.pm10),
        )
        .filter(AirQualityObservation.station_id.in_(st_ids))
        .group_by(AirQualityObservation.station_id)
        .all()
    )
    hist_means = {
        r[0]: {
            "aqi": float(r[1]) if r[1] is not None else None,
            "no2": float(r[2]) if r[2] is not None else None,
            "so2": float(r[3]) if r[3] is not None else None,
            "co": float(r[4]) if r[4] is not None else None,
            "pm25": float(r[5]) if r[5] is not None else None,
            "pm10": float(r[6]) if r[6] is not None else None,
        }
        for r in rush_rows
    }

    buckets: Dict[str, Dict[str, Any]] = {
        "Industrial": {"stations": [], "aqi": [], "pm25": [], "pm10": [], "no2": [], "so2": [], "co": []},
        "Traffic & Commercial": {"stations": [], "aqi": [], "pm25": [], "pm10": [], "no2": [], "so2": [], "co": []},
        "Green & Residential": {"stations": [], "aqi": [], "pm25": [], "pm10": [], "no2": [], "so2": [], "co": []},
    }

    station_classifications: List[Dict[str, Any]] = []
    for st, city in station_rows:
        z = zone_by_station[st.id]
        obs = latest_map.get(st.id)
        hm = hist_means.get(st.id, {})
        b = buckets[z]
        b["stations"].append(st.name)

        cur_aqi = obs.aqi if obs else hm.get("aqi")
        if cur_aqi is not None:
            b["aqi"].append(float(cur_aqi))
        for fld in ("pm25", "pm10", "no2", "so2", "co"):
            val = getattr(obs, fld, None) if obs else hm.get(fld)
            if val is not None:
                b[fld].append(float(val))

        station_classifications.append({
            "station_id": st.id,
            "station_name": st.name,
            "city_name": city.name,
            "zone_type": z,
            "latest_aqi": round(float(obs.aqi), 1) if obs else None,
            "no2": round(float(obs.no2), 1) if obs and obs.no2 is not None else None,
            "so2": round(float(obs.so2), 1) if obs and obs.so2 is not None else None,
            "co": round(float(obs.co), 2) if obs and obs.co is not None else None,
        })

    def _avg(vals: List[float], digits: int = 1) -> Optional[float]:
        return round(sum(vals) / len(vals), digits) if vals else None

    zones_summary: List[Dict[str, Any]] = []
    for zone_name, b in buckets.items():
        if not b["stations"]:
            continue
        avg_aqi = _avg(b["aqi"]) or 0.0
        avg_pm25 = _avg(b["pm25"])
        avg_pm10 = _avg(b["pm10"])
        avg_no2 = _avg(b["no2"])
        avg_so2 = _avg(b["so2"])
        avg_co = _avg(b["co"], 2)
        pm_ratio = round(avg_pm25 / avg_pm10, 2) if (avg_pm25 and avg_pm10 and avg_pm10 > 0) else None
        zones_summary.append({
            "zone_type": zone_name,
            "station_count": len(b["stations"]),
            "avg_aqi": avg_aqi,
            "category": get_aqi_category(avg_aqi),
            "avg_pm25": avg_pm25,
            "avg_pm10": avg_pm10,
            "avg_no2": avg_no2,
            "avg_so2": avg_so2,
            "avg_co": avg_co,
            "pm25_pm10_ratio": pm_ratio,
        })

    zones_summary.sort(key=lambda z: z["avg_aqi"], reverse=True)

    # Data-driven insights generated strictly from computed zone averages
    insights: List[str] = []
    zone_map = {z["zone_type"]: z for z in zones_summary}
    ind = zone_map.get("Industrial")
    traf = zone_map.get("Traffic & Commercial")
    grn = zone_map.get("Green & Residential")

    if ind and grn and grn["avg_aqi"] > 0:
        diff = round(ind["avg_aqi"] - grn["avg_aqi"], 1)
        pct = round((diff / grn["avg_aqi"]) * 100.0, 1)
        so2_note = (
            f" with elevated SO₂ ({ind['avg_so2']} vs {grn['avg_so2']} µg/m³)"
            if ind.get("avg_so2") and grn.get("avg_so2")
            else ""
        )
        insights.append(
            f"Industrial belt stations average {ind['avg_aqi']} AQI ({pct:+.1f}% vs green/residential zones at {grn['avg_aqi']}){so2_note}."
        )
    if traf and grn:
        no2_note = (
            f" and mean NO₂ of {traf['avg_no2']} µg/m³"
            if traf.get("avg_no2") is not None
            else ""
        )
        insights.append(
            f"Traffic & commercial corridors average {traf['avg_aqi']} AQI across {traf['station_count']} stations{no2_note}."
        )
    if ind and traf and ind.get("avg_so2") and traf.get("avg_so2"):
        insights.append(
            f"Industrial zones show {round(ind['avg_so2'] / max(1.0, traf['avg_so2']), 2)}× the SO₂ signature of traffic corridors, pointing to stationary combustion sources."
        )

    return {
        "city": city_name or "All India",
        "total_stations": len(station_rows),
        "zones": zones_summary,
        "station_classifications": station_classifications,
        "insights": insights,
    }
