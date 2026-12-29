import os
from typing import List, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "SmartCity AirGuard AI 2.0"
    VERSION: str = "2.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_STR: str = "/api"

    # CORS configuration
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    # Database
    _BACKEND_DIR: str = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    DATABASE_URL: str = f"sqlite:///{os.path.join(_BACKEND_DIR, 'airguard.db').replace(os.sep, '/')}"

    # File and Model storage
    DATASETS_DIR: str = os.path.join(_BACKEND_DIR, "datasets")
    MODELS_DIR: str = os.path.join(_BACKEND_DIR, "saved_models")

    # External APIs
    OPENAQ_API_KEY: str = ""
    WEATHER_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    GOOGLE_MAPS_API_KEY: str = ""

    # Security & Authentication
    SECRET_KEY: str = "airguard-dev-secret-key-change-in-production-9f8e7d6c5b4a"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Optional Email Alerts (SMTP) - disabled unless SMTP_HOST and SMTP_FROM_EMAIL are set
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_USE_TLS: bool = True
    ALERT_EMAIL_RECIPIENTS: str = ""

    # Performance & Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = 180
    ENABLE_BACKGROUND_REFRESH: bool = True

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )

settings = Settings()
os.makedirs(settings.DATASETS_DIR, exist_ok=True)
os.makedirs(settings.MODELS_DIR, exist_ok=True)
