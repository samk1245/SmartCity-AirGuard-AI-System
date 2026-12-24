from datetime import datetime
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.database import get_db
from app.models.models import (
    SystemActivityLog,
    User,
    UserAlertPreference,
    UserFavoriteCity,
    UserSearchHistory,
)
from app.schemas.auth_schemas import (
    FavoriteCityRequest,
    FavoriteCityResponse,
    SearchHistoryRequest,
    SearchHistoryResponse,
    TokenResponse,
    UserAlertPrefCreate,
    UserAlertPrefResponse,
    UserLoginRequest,
    UserProfileUpdate,
    UserRegisterRequest,
    UserResponse,
)

router = APIRouter()


def _log_activity(db: Session, category: str, action: str, actor_email: str | None = None, level: str = "INFO", details: str | None = None) -> None:
    db.add(SystemActivityLog(
        level=level,
        category=category,
        actor_email=actor_email,
        action=action,
        details=details,
    ))


@router.post("/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED, tags=["Authentication"])
def register_user(payload: UserRegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please provide a valid email address.")

    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        role="citizen",
        is_active=True,
        preferred_city=payload.preferred_city,
        last_login_at=datetime.utcnow(),
    )
    db.add(user)
    db.flush()
    if payload.preferred_city:
        db.add(UserFavoriteCity(user_id=user.id, city_name=payload.preferred_city))

    _log_activity(db, "AUTH", "New user registered", actor_email=email)
    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": str(user.id), "email": user.email, "role": user.role})
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/auth/login", response_model=TokenResponse, tags=["Authentication"])
def login_user(payload: UserLoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        _log_activity(db, "AUTH", "Failed login attempt", actor_email=email, level="WARNING")
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account has been deactivated by an administrator.")

    user.last_login_at = datetime.utcnow()
    _log_activity(db, "AUTH", "User logged in", actor_email=user.email)
    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": str(user.id), "email": user.email, "role": user.role})
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/auth/logout", tags=["Authentication"])
def logout_user(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _log_activity(db, "AUTH", "User logged out", actor_email=current_user.email)
    db.commit()
    return {"status": "logged_out", "email": current_user.email}


@router.get("/auth/me", response_model=UserResponse, tags=["Authentication"])
def get_my_profile(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/auth/me", response_model=UserResponse, tags=["Authentication"])
def update_my_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.preferred_city is not None:
        current_user.preferred_city = payload.preferred_city.strip()
    if payload.alert_aqi_threshold is not None:
        current_user.alert_aqi_threshold = payload.alert_aqi_threshold
    if payload.email_alerts_enabled is not None:
        current_user.email_alerts_enabled = payload.email_alerts_enabled

    _log_activity(db, "AUTH", "Updated profile preferences", actor_email=current_user.email)
    db.commit()
    db.refresh(current_user)
    return current_user


# --- User-Scoped Favorite Cities ---

@router.get("/user/favorites", response_model=List[FavoriteCityResponse], tags=["User Personalization"])
def get_user_favorites(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return (
        db.query(UserFavoriteCity)
        .filter(UserFavoriteCity.user_id == current_user.id)
        .order_by(UserFavoriteCity.created_at.desc())
        .all()
    )


@router.post("/user/favorites", response_model=FavoriteCityResponse, status_code=201, tags=["User Personalization"])
def add_user_favorite(
    payload: FavoriteCityRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    city_name = payload.city_name.strip()
    existing = (
        db.query(UserFavoriteCity)
        .filter(UserFavoriteCity.user_id == current_user.id, UserFavoriteCity.city_name == city_name)
        .first()
    )
    if existing:
        return existing
    fav = UserFavoriteCity(user_id=current_user.id, city_name=city_name)
    db.add(fav)
    db.commit()
    db.refresh(fav)
    return fav


@router.delete("/user/favorites/{city_name}", tags=["User Personalization"])
def remove_user_favorite(
    city_name: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fav = (
        db.query(UserFavoriteCity)
        .filter(UserFavoriteCity.user_id == current_user.id, UserFavoriteCity.city_name == city_name)
        .first()
    )
    if not fav:
        raise HTTPException(status_code=404, detail="Favorite city not found.")
    db.delete(fav)
    db.commit()
    return {"status": "removed", "city_name": city_name}


# --- User-Scoped Search History ---

@router.get("/user/history", response_model=List[SearchHistoryResponse], tags=["User Personalization"])
def get_user_search_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return (
        db.query(UserSearchHistory)
        .filter(UserSearchHistory.user_id == current_user.id)
        .order_by(UserSearchHistory.searched_at.desc())
        .limit(30)
        .all()
    )


@router.post("/user/history", response_model=SearchHistoryResponse, status_code=201, tags=["User Personalization"])
def record_user_search(
    payload: SearchHistoryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = UserSearchHistory(
        user_id=current_user.id,
        query=payload.query.strip(),
        city_name=payload.city_name.strip() if payload.city_name else None,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


@router.delete("/user/history", tags=["User Personalization"])
def clear_user_search_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(UserSearchHistory).filter(UserSearchHistory.user_id == current_user.id).delete()
    db.commit()
    return {"status": "cleared"}


# --- User-Scoped Alert Preferences ---

@router.get("/user/alert-preferences", response_model=List[UserAlertPrefResponse], tags=["User Personalization"])
def list_user_alert_preferences(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return (
        db.query(UserAlertPreference)
        .filter(UserAlertPreference.user_id == current_user.id)
        .order_by(UserAlertPreference.created_at.desc())
        .all()
    )


@router.post("/user/alert-preferences", response_model=UserAlertPrefResponse, status_code=201, tags=["User Personalization"])
def create_user_alert_preference(
    payload: UserAlertPrefCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = UserAlertPreference(
        user_id=current_user.id,
        city_name=payload.city_name.strip(),
        pollutant=payload.pollutant.lower(),
        threshold=payload.threshold,
        severity=payload.severity,
        is_active=True,
    )
    db.add(pref)
    db.commit()
    db.refresh(pref)
    return pref


@router.delete("/user/alert-preferences/{pref_id}", tags=["User Personalization"])
def delete_user_alert_preference(
    pref_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = (
        db.query(UserAlertPreference)
        .filter(UserAlertPreference.id == pref_id, UserAlertPreference.user_id == current_user.id)
        .first()
    )
    if not pref:
        raise HTTPException(status_code=404, detail="Alert preference not found.")
    db.delete(pref)
    db.commit()
    return {"status": "deleted", "id": pref_id}
