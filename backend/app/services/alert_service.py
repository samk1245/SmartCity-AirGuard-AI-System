from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.models import AlertRecord, AlertRule, AirQualityObservation, Station, City

# Cooldown window to prevent duplicate alert notifications (in hours)
ALERT_COOLDOWN_HOURS = 4

def check_and_create_observation_alerts(
    db: Session, 
    obs: AirQualityObservation
) -> Optional[AlertRecord]:
    """
    Evaluates a new or current observation against health thresholds.
    Triggers an alert only if cooldown period has elapsed since previous alert for this station.
    """
    station = db.query(Station).filter(Station.id == obs.station_id).first()
    if not station:
        return None

    city_name = station.city.name if station.city else "Unknown City"

    # Determine severity
    severity = None
    message = None
    pollutant = obs.primary_pollutant or "AQI"

    if obs.aqi >= 401:
        severity = "Critical"
        message = (
            f"CRITICAL HEALTH HAZARD: Severe AQI ({obs.aqi:.0f}) recorded at {station.name}, {city_name}. "
            "May cause respiratory effects even in healthy people; serious risk for vulnerable populations."
        )
    elif obs.aqi >= 301:
        severity = "Danger"
        message = (
            f"HIGH POLLUTION WARNING: Very Poor AQI ({obs.aqi:.0f}) at {station.name}, {city_name}. "
            f"Elevated {pollutant.upper()} levels. Outdoor activities should be avoided."
        )
    elif obs.aqi >= 201:
        severity = "Warning"
        message = (
            f"POLLUTION ADVISORY: Poor AQI ({obs.aqi:.0f}) at {station.name}, {city_name}. "
            "People with existing asthma or lung disease should wear N95 masks."
        )

    if not severity:
        return None

    # Check cooldown against recent alerts for this station
    cutoff = datetime.utcnow() - timedelta(hours=ALERT_COOLDOWN_HOURS)
    recent_alert = db.query(AlertRecord)\
        .filter(AlertRecord.station_id == obs.station_id)\
        .filter(AlertRecord.severity == severity)\
        .filter(AlertRecord.triggered_at >= cutoff)\
        .first()

    if recent_alert:
        return None # Cooldown active

    alert = AlertRecord(
        station_id=station.id,
        city_name=city_name,
        station_name=station.name,
        severity=severity,
        alert_type="ObservedThreshold",
        pollutant=pollutant.upper(),
        measured_value=obs.aqi,
        threshold_value=200.0 if severity == "Warning" else (300.0 if severity == "Danger" else 400.0),
        message=message,
        triggered_at=obs.timestamp or datetime.utcnow(),
        is_acknowledged=False
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert

def get_alerts_list(
    db: Session,
    station_id: Optional[int] = None,
    city_name: Optional[str] = None,
    severity: Optional[str] = None,
    is_acknowledged: Optional[bool] = None,
    limit: int = 50
) -> List[AlertRecord]:
    """Retrieves alerts matching filter criteria sorted with newest first."""
    query = db.query(AlertRecord)
    if station_id:
        query = query.filter(AlertRecord.station_id == station_id)
    if city_name:
        query = query.filter(AlertRecord.city_name.ilike(f"%{city_name}%"))
    if severity:
        query = query.filter(AlertRecord.severity == severity)
    if is_acknowledged is not None:
        query = query.filter(AlertRecord.is_acknowledged == is_acknowledged)

    return query.order_by(AlertRecord.triggered_at.desc()).limit(limit).all()

def acknowledge_alert(db: Session, alert_id: int) -> Optional[AlertRecord]:
    """Marks an alert record as acknowledged."""
    alert = db.query(AlertRecord).filter(AlertRecord.id == alert_id).first()
    if not alert:
        return None

    alert.is_acknowledged = True
    alert.acknowledged_at = datetime.utcnow()
    db.commit()
    db.refresh(alert)
    return alert


def list_alert_rules(db: Session) -> List[AlertRule]:
    return db.query(AlertRule).order_by(AlertRule.created_at.desc()).all()


def create_alert_rule(
    db: Session,
    name: str,
    pollutant: str,
    threshold: float,
    severity: str,
    city_name: Optional[str] = None,
) -> AlertRule:
    rule = AlertRule(
        name=name.strip(),
        city_name=city_name.strip() if city_name and city_name.strip() else None,
        pollutant=pollutant.lower(),
        threshold=threshold,
        severity=severity,
        is_active=True,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule


def delete_alert_rule(db: Session, rule_id: int) -> bool:
    rule = db.query(AlertRule).filter(AlertRule.id == rule_id).first()
    if not rule:
        return False
    db.delete(rule)
    db.commit()
    return True


def evaluate_alert_rules(db: Session) -> Dict[str, Any]:
    """
    Evaluates all active user-configured AlertRules against the latest observation
    for each active station and creates AlertRecord entries when thresholds are exceeded.
    """
    rules = db.query(AlertRule).filter(AlertRule.is_active == True).all()
    if not rules:
        return {"evaluated_rules": 0, "triggered_alerts": 0, "alerts": []}

    latest_subq = (
        db.query(
            AirQualityObservation.station_id,
            func.max(AirQualityObservation.timestamp).label("max_ts"),
        )
        .group_by(AirQualityObservation.station_id)
        .subquery()
    )
    latest_rows = (
        db.query(AirQualityObservation)
        .join(
            latest_subq,
            (AirQualityObservation.station_id == latest_subq.c.station_id)
            & (AirQualityObservation.timestamp == latest_subq.c.max_ts),
        )
        .all()
    )

    cutoff = datetime.utcnow() - timedelta(hours=ALERT_COOLDOWN_HOURS)
    created_alerts: List[AlertRecord] = []

    for obs in latest_rows:
        st = obs.station
        if not st or not st.is_active:
            continue
        city_name = st.city.name if st.city else "Unknown"

        for rule in rules:
            if rule.city_name and rule.city_name.lower() != city_name.lower():
                continue
            val = getattr(obs, rule.pollutant, None)
            if val is None or float(val) < rule.threshold:
                continue

            existing = (
                db.query(AlertRecord)
                .filter(
                    AlertRecord.station_id == st.id,
                    AlertRecord.pollutant == rule.pollutant.upper(),
                    AlertRecord.threshold_value == rule.threshold,
                    AlertRecord.triggered_at >= cutoff,
                )
                .first()
            )
            if existing:
                continue

            alert = AlertRecord(
                station_id=st.id,
                city_name=city_name,
                station_name=st.name,
                severity=rule.severity,
                alert_type="CustomThreshold",
                pollutant=rule.pollutant.upper(),
                measured_value=round(float(val), 1),
                threshold_value=rule.threshold,
                message=(
                    f"[{rule.name}] {rule.pollutant.upper()} reached {val:.1f} "
                    f"(threshold {rule.threshold:.0f}) at {st.name}, {city_name}."
                ),
                triggered_at=datetime.utcnow(),
                is_acknowledged=False,
            )
            db.add(alert)
            created_alerts.append(alert)

    if created_alerts:
        db.commit()
        for a in created_alerts:
            db.refresh(a)

    return {
        "evaluated_rules": len(rules),
        "triggered_alerts": len(created_alerts),
        "alerts": [
            {
                "id": a.id,
                "city_name": a.city_name,
                "station_name": a.station_name,
                "severity": a.severity,
                "pollutant": a.pollutant,
                "measured_value": a.measured_value,
                "threshold_value": a.threshold_value,
                "message": a.message,
            }
            for a in created_alerts
        ],
    }
