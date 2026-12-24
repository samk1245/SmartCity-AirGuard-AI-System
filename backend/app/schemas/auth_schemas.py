from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class UserRegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=180)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    preferred_city: str = Field(default="Delhi", max_length=100)


class UserLoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=180)
    password: str = Field(..., min_length=1, max_length=128)


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    preferred_city: Optional[str] = Field(None, max_length=100)
    alert_aqi_threshold: Optional[float] = Field(None, ge=25, le=500)
    email_alerts_enabled: Optional[bool] = None


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    preferred_city: Optional[str] = "Delhi"
    alert_aqi_threshold: float = 200.0
    email_alerts_enabled: bool = True
    created_at: datetime
    last_login_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class FavoriteCityRequest(BaseModel):
    city_name: str = Field(..., min_length=2, max_length=100)


class FavoriteCityResponse(BaseModel):
    id: int
    city_name: str
    created_at: datetime

    class Config:
        from_attributes = True


class SearchHistoryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=150)
    city_name: Optional[str] = Field(None, max_length=100)


class SearchHistoryResponse(BaseModel):
    id: int
    query: str
    city_name: Optional[str] = None
    searched_at: datetime

    class Config:
        from_attributes = True


class UserAlertPrefCreate(BaseModel):
    city_name: str = Field(..., min_length=2, max_length=100)
    pollutant: str = Field(default="aqi", max_length=20)
    threshold: float = Field(..., ge=1, le=1000)
    severity: str = Field(default="Warning", max_length=20)


class UserAlertPrefResponse(BaseModel):
    id: int
    city_name: str
    pollutant: str
    threshold: float
    severity: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class AdminUserUpdateRequest(BaseModel):
    role: Optional[str] = Field(None, pattern="^(citizen|admin)$")
    is_active: Optional[bool] = None


class AdminCityCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    state: str = Field(..., min_length=2, max_length=100)
    country: str = Field(default="India", max_length=50)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)


class AdminStationCreateRequest(BaseModel):
    city_id: int
    name: str = Field(..., min_length=2, max_length=150)
    code: str = Field(..., min_length=2, max_length=50)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    elevation: float = Field(default=100.0)


class AdminStationUpdateRequest(BaseModel):
    is_active: Optional[bool] = None
    name: Optional[str] = Field(None, min_length=2, max_length=150)
