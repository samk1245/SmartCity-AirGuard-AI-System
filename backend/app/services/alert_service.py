from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.models import AlertRecord, AlertRule, AirQualityObservation, Station, User
from app.services.aqi_calculator import get_aqi_category
from app.services.email_service import send_alert_email, is_email_configured

# Cooldown window to prevent duplicate alert notifications (in hours)
ALERT_COOLDOWN_HOURS = 4


def _build_event_key(station_id: int, pollutant: str, severity: str, ts: datetime) -> str:
    """Bucket timestamp into 4-hour windows to prevent duplicate alerts for the same event."""
    bucket_hour = (ts.hour // ALERT_COOLDOWN_HOURS) * ALERT_COOLDOWN_HOURS
    bucket = ts.strftime(f"%Y%m%d{bucket_hour:02d}")
    return f"{station_id}:{pollutant.upper()}:{severity}:{bucket}"


def _health_rec_for_value(pollutant: str, value: float) -> str:
    if pollutant.lower() == "aqi":
        cat = get_aqi_category(value)
    elif value >= 250:
        cat = "Severe"
    elif value >= 120:
        cat = "Very Poor"
    elif value >= 90:
        cat = "Poor"
    else:
        cat = "Moderate"

    recs = {
        "Severe": "Stay indoors with windows sealed and HEPA air filtration if available. Use a tight-fit N95/N99 respirator if outdoor transit is unavoidable.",
        "Very Poor": "Avoid outdoor exercise and prolonged commutes. Sensitive groups (children, elderly, asthmatics) should remain indoors and keep rescue inhalers handy.",
        "Poor": "Limit vigorous outdoor activity and wear a certified N95 mask near heavy traffic. Keep street-facing windows closed during peak hours.",
        "Moderate": "Unusually sensitive individuals should reduce prolonged outdoor exertion near arterial roads.",
        "Satisfactory": "Air quality is acceptable for most people; monitor symptoms if unusually sensitive.",
        "Good": "Clean ambient air. Normal outdoor activities are safe.",
    }
    return recs.get(cat, recs["Moderate"])


def check_and_create_observation_alerts(
    db: Session,
    obs: AirQualityObservation,
) -> Optional[AlertRecord]:
    """
    Evaluates a new or current observation against health thresholds.
    Uses both event-key deduplication and a 4-hour cooldown window.
    """
    station = db.query(Station).filter(Station.id == obs.station_id).first()
    if not station:
        return None

    city_name = station.city.name if station.city else "Unknown City"
    pollutant = obs.primary_pollutant or "AQI"
    severity = None
    message = None
    threshold_val = 200.0

    if obs.aqi >= 401:
        severity = "Critical"
        threshold_val = 400.0
        message = (
            f"Severe pollution alert: AQI reached {obs.aqi:.0f} at {station.name}, {city_name}. "
            "May cause respiratory effects even in healthy individuals."
        )
    elif obs.aqi >= 301:
        severity = "Danger"
        threshold_val = 300.0
        message = (
            f"Very Poor air quality alert: AQI reached {obs.aqi:.0f} at {station.name}, {city_name}. "
            f"Elevated {pollutant.upper()} detected; avoid outdoor exertion."
        )
    elif obs.aqi >= 201:
        severity = "Warning"
        threshold_val = 200.0
        message = (
            f"Poor air quality advisory: AQI reached {obs.aqi:.0f} at {station.name}, {city_name}. "
            "Sensitive groups should wear N95 masks outdoors."
        )

    if not severity:
        return None

    ts = obs.timestamp or datetime.utcnow()
    event_key = _build_event_key(station.id, pollutant, severity, ts)
    cutoff = datetime.utcnow() - timedelta(hours=ALERT_COOLDOWN_HOURS)

    recent_alert = (
        db.query(AlertRecord)
        .filter(AlertRecord.station_id == obs.station_id)
        .filter(
            (AlertRecord.event_key == event_key)
            | ((AlertRecord.severity == severity) & (AlertRecord.triggered_at >= cutoff))
        )
        .first()
    )
    if recent_alert:
        return None

    health_rec = _health_rec_for_value("aqi", obs.aqi)
    alert = AlertRecord(
        station_id=station.id,
        city_name=city_name,
        station_name=station.name,
        severity=severity,
        alert_type="ObservedThreshold",
        pollutant=pollutant.upper(),
        measured_value=round(float(obs.aqi), 1),
        threshold_value=threshold_val,
        message=message,
        health_recommendation=health_rec,
        event_key=event_key,
        triggered_at=ts,
        is_read=False,
        is_dismissed=False,
        is_acknowledged=False,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)

    # Optional SMTP notification for Danger/Critical alerts
    if severity in ("Danger", "Critical") and is_email_configured():
        opt_in_emails = [
            u.email
            for u in db.query(User).filter(User.email_alerts_enabled == True, User.is_active == True).all()
            if obs.aqi >= (u.alert_aqi_threshold or 200.0)
        ]
        send_alert_email(
            subject=f"[AirGuard {severity}] {city_name} AQI {obs.aqi:.0f} ({station.name})",
            body=f"{message}\n\nRecommended Action:\n{health_rec}",
            extra_recipients=opt_in_emails,
        )

    return alert


def get_alerts_list(
    db: Session,
    station_id: Optional[int] = None,
    city_name: Optional[str] = None,
    severity: Optional[str] = None,
    is_acknowledged: Optional[bool] = None,
    is_read: Optional[bool] = None,
    include_dismissed: bool = False,
    limit: int = 50,
) -> List[AlertRecord]:
    """Retrieves alerts matching filter criteria sorted with newest first."""
    query = db.query(AlertRecord)
    if not include_dismissed:
        query = query.filter((AlertRecord.is_dismissed == False) | (AlertRecord.is_dismissed == None))
    if station_id:
        query = query.filter(AlertRecord.station_id == station_id)
    if city_name:
        query = query.filter(AlertRecord.city_name.ilike(f"%{city_name}%"))
    if severity:
        query = query.filter(AlertRecord.severity == severity)
    if is_acknowledged is not None:
        query = query.filter(AlertRecord.is_acknowledged == is_acknowledged)
    if is_read is not None:
        query = query.filter(AlertRecord.is_read == is_read)

    return query.order_by(AlertRecord.triggered_at.desc()).limit(limit).all()


def acknowledge_alert(db: Session, alert_id: int) -> Optional[AlertRecord]:
    """Marks an alert record as acknowledged and read."""
    alert = db.query(AlertRecord).filter(AlertRecord.id == alert_id).first()
    if not alert:
        return None
    now = datetime.utcnow()
    alert.is_acknowledged = True
    alert.acknowledged_at = now
    alert.is_read = True
    alert.read_at = alert.read_at or now
    db.commit()
    db.refresh(alert)
    return alert


def mark_alert_read(db: Session, alert_id: int) -> Optional[AlertRecord]:
    """Marks a single notification as read."""
    alert = db.query(AlertRecord).filter(AlertRecord.id == alert_id).first()
    if not alert:
        return None
    alert.is_read = True
    alert.read_at = alert.read_at or datetime.utcnow()
    db.commit()
    db.refresh(alert)
    return alert


def dismiss_alert(db: Session, alert_id: int) -> Optional[AlertRecord]:
    """Dismisses an alert from the active notification inbox while preserving history."""
    alert = db.query(AlertRecord).filter(AlertRecord.id == alert_id).first()
    if not alert:
        return None
    now = datetime.utcnow()
    alert.is_dismissed = True
    alert.dismissed_at = now
    alert.is_read = True
    alert.read_at = alert.read_at or now
    db.commit()
    db.refresh(alert)
    return alert


def mark_all_alerts_read(db: Session) -> int:
    """Marks all active unread alerts as read and returns the updated count."""
    now = datetime.utcnow()
    updated = (
        db.query(AlertRecord)
        .filter((AlertRecord.is_read == False) | (AlertRecord.is_read == None))
        .update({AlertRecord.is_read: True, AlertRecord.read_at: now}, synchronize_session=False)
    )
    db.commit()
    return int(updated)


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
    for each active station and creates AlertRecord entries with event-key deduplication.
    """
    rules = db.query(AlertRule).filter(AlertRule.is_active == True).all()
    if not rules:
        return {"evaluated_rules": 0, "triggered_alerts": 0, "emails_sent": 0, "alerts": []}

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

    now = datetime.utcnow()
    cutoff = now - timedelta(hours=ALERT_COOLDOWN_HOURS)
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

            event_key = _build_event_key(st.id, rule.pollutant, f"{rule.severity}:{int(rule.threshold)}", now)
            existing = (
                db.query(AlertRecord)
                .filter(
                    AlertRecord.station_id == st.id,
                    (AlertRecord.event_key == event_key)
                    | (
                        (AlertRecord.pollutant == rule.pollutant.upper())
                        & (AlertRecord.threshold_value == rule.threshold)
                        & (AlertRecord.triggered_at >= cutoff)
                    ),
                )
                .first()
            )
            if existing:
                continue

            rec_text = _health_rec_for_value(rule.pollutant, float(val))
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
                health_recommendation=rec_text,
                event_key=event_key,
                triggered_at=now,
                is_read=False,
                is_dismissed=False,
                is_acknowledged=False,
            )
            db.add(alert)
            created_alerts.append(alert)

    emails_sent = 0
    if created_alerts:
        db.commit()
        for a in created_alerts:
            db.refresh(a)
        if is_email_configured():
            summary_lines = [f"- [{a.severity}] {a.city_name} ({a.station_name}): {a.message}" for a in created_alerts[:15]]
            sent, _ = send_alert_email(
                subject=f"[AirGuard] {len(created_alerts)} New Pollution Alert(s) Triggered",
                body="The following alert rules were triggered:\n\n" + "\n".join(summary_lines),
            )
            if sent:
                emails_sent = 1

    return {
        "evaluated_rules": len(rules),
        "triggered_alerts": len(created_alerts),
        "emails_sent": emails_sent,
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
                "health_recommendation": a.health_recommendation,
            }
            for a in created_alerts
        ],
    }
