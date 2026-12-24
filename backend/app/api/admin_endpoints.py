from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.cache import api_cache
from app.core.rate_limit import rate_limiter
from app.core.security import require_admin
from app.db.database import get_db
from app.models.models import (
    AirQualityObservation,
    AlertRecord,
    City,
    ForecastRecord,
    ModelMetadata,
    Station,
    SystemActivityLog,
    User,
)
from app.schemas.auth_schemas import (
    AdminCityCreateRequest,
    AdminStationCreateRequest,
    AdminStationUpdateRequest,
    AdminUserUpdateRequest,
    UserResponse,
)

router = APIRouter(prefix="/admin", tags=["Admin Console"])


@router.get("/overview")
def get_admin_overview(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """System-wide health, database counts, API rate-limit telemetry, and error monitoring."""
    return {
        "api_health": {
            "status": "operational",
            **rate_limiter.stats(),
            "cache_entries": len(getattr(api_cache, "_store", {})),
        },
        "database_stats": {
            "users_count": db.query(User).count(),
            "cities_count": db.query(City).count(),
            "stations_count": db.query(Station).count(),
            "active_stations_count": db.query(Station).filter(Station.is_active == True).count(),
            "observations_count": db.query(AirQualityObservation).count(),
            "forecasts_count": db.query(ForecastRecord).count(),
            "alerts_count": db.query(AlertRecord).count(),
            "models_count": db.query(ModelMetadata).count(),
        },
        "recent_errors_count": db.query(SystemActivityLog).filter(SystemActivityLog.level == "ERROR").count(),
    }


@router.get("/users", response_model=List[UserResponse])
def list_all_users(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return db.query(User).order_by(User.created_at.desc()).all()


@router.patch("/users/{user_id}", response_model=UserResponse)
def update_user_role_or_status(
    user_id: int,
    payload: AdminUserUpdateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.id == admin_user.id and payload.is_active is False:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate their own account.")
    if payload.role is not None:
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active

    db.add(SystemActivityLog(
        level="INFO",
        category="ADMIN",
        actor_email=admin_user.email,
        action=f"Updated user {user.email}",
        details=f"role={user.role}, is_active={user.is_active}",
    ))
    db.commit()
    db.refresh(user)
    return user


@router.post("/cities", status_code=201)
def create_city(
    payload: AdminCityCreateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    existing = db.query(City).filter(City.name.ilike(payload.name.strip())).first()
    if existing:
        raise HTTPException(status_code=409, detail="City already exists.")
    city = City(
        name=payload.name.strip(),
        state=payload.state.strip(),
        country=payload.country.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
    )
    db.add(city)
    db.add(SystemActivityLog(
        level="INFO",
        category="ADMIN",
        actor_email=admin_user.email,
        action=f"Added city {city.name}",
        details=f"state={city.state}",
    ))
    db.commit()
    db.refresh(city)
    api_cache.clear()
    return {"id": city.id, "name": city.name, "state": city.state, "latitude": city.latitude, "longitude": city.longitude}


@router.post("/stations", status_code=201)
def create_station(
    payload: AdminStationCreateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    city = db.query(City).filter(City.id == payload.city_id).first()
    if not city:
        raise HTTPException(status_code=404, detail="Parent city not found.")
    existing_code = db.query(Station).filter(Station.code == payload.code.strip()).first()
    if existing_code:
        raise HTTPException(status_code=409, detail="Station code already exists.")

    station = Station(
        city_id=payload.city_id,
        name=payload.name.strip(),
        code=payload.code.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        elevation=payload.elevation,
        is_active=True,
    )
    db.add(station)
    db.add(SystemActivityLog(
        level="INFO",
        category="ADMIN",
        actor_email=admin_user.email,
        action=f"Added monitoring station {station.code}",
        details=f"city={city.name}, name={station.name}",
    ))
    db.commit()
    db.refresh(station)
    api_cache.clear()
    return {"id": station.id, "name": station.name, "code": station.code, "city_id": station.city_id, "is_active": station.is_active}


@router.patch("/stations/{station_id}")
def update_station(
    station_id: int,
    payload: AdminStationUpdateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Station not found.")
    if payload.is_active is not None:
        station.is_active = payload.is_active
    if payload.name is not None:
        station.name = payload.name.strip()

    db.add(SystemActivityLog(
        level="INFO",
        category="ADMIN",
        actor_email=admin_user.email,
        action=f"Updated station {station.code}",
        details=f"is_active={station.is_active}",
    ))
    db.commit()
    db.refresh(station)
    api_cache.clear()
    return {"id": station.id, "name": station.name, "code": station.code, "is_active": station.is_active}


@router.get("/logs")
def get_system_logs(
    level: Optional[str] = Query(None, description="Filter by INFO, WARNING, ERROR"),
    limit: int = Query(50, ge=1, le=200),
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(SystemActivityLog)
    if level:
        query = query.filter(SystemActivityLog.level == level.upper())
    logs = query.order_by(SystemActivityLog.created_at.desc()).limit(limit).all()
    return [
        {
            "id": log.id,
            "level": log.level,
            "category": log.category,
            "actor_email": log.actor_email,
            "action": log.action,
            "details": log.details,
            "created_at": log.created_at.isoformat() if log.created_at else None,
        }
        for log in logs
    ]
