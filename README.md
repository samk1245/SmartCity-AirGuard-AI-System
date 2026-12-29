# SmartCity AirGuard AI

**Air Pollution Prediction, Monitoring & Analytics Platform for Indian Cities**

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%200.110+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%208-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript%206-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Scikit-Learn](https://img.shields.io/badge/ML-Scikit--Learn-F7931E?logo=scikitlearn&logoColor=white)](https://scikit-learn.org)
[![CPCB NAQI](https://img.shields.io/badge/Standard-CPCB%20NAQI%20India-0F6E4A)](https://cpcb.nic.in)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

---

## 1. Project Overview

**SmartCity AirGuard AI** is a full-stack environmental monitoring, geospatial visualization, and machine learning forecasting platform built on **FastAPI**, **React 19**, **TypeScript**, **SQLAlchemy**, and **scikit-learn**. It supports Indian cities and states using statutory **CPCB National Air Quality Index (NAQI)** sub-index breakpoints across six criteria pollutants (`PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, and `O3`).

### Data Source Transparency
- **Bundled Baseline Database**: The seeded SQLite database currently contains **48 Indian cities**, **111 monitoring station entries**, and **273,102 hourly observations** (`data_source = sample_dataset`, spanning `2026-07-17` to `2026-11-07`) generated to reflect realistic diurnal, weekday/weekend, seasonal, and meteorological dispersion patterns. It is **not** presented as live government sensor telemetry.
- **CSV Upload Pipeline**: Users can ingest real CPCB/OpenAQ CSV datasets via `/api/data/upload`, with schema validation, range sanitization, and deduplication.
- **Live Coordinate Queries**: On-demand coordinate lookups (`/api/live-location/air-quality`) query the public **Open-Meteo Air Quality & Weather API** (flagged `is_modeled: true`) and **OpenStreetMap Nominatim** for reverse geocoding.

---

## 2. Key Features

### AI/ML Prediction & Evaluation Pipeline
- **Multi-Model Training & Versioning**: Supports `HistGradientBoosting`, `RandomForest`, `ExtraTrees`, and regularized `Ridge` regressors (`POST /api/models/train`), saving versioned `.joblib` artifacts and metadata (`GET /api/models/versions`, `POST /api/models/activate/{version}`).
- **Leakage-Free Preprocessing**: Strictly causal forward-fill bounded to short sensor dropouts (`clean_missing_observations`), duplicate removal, negative-value sanitization, chronological train/test splits, and train-split-only weather median imputation.
- **Dedicated Particulate Models**: Separate sub-models for `AQI`, `PM2.5`, and `PM10`.
- **Multi-Horizon Forecasting**: Autoregressive hourly forecasting for **24h, 48h, 7 days (168h), and 30 days (720h)** with 10th–90th quantile prediction intervals widening with lead time.
- **Comprehensive Validation Metrics**: Held-out `MAE`, `RMSE`, `R²`, `MAPE`, residual error histogram, permutation feature importance, and comparisons against **Mean**, **Lag-1 Persistence**, and **Lag-24 Seasonal Persistence** baselines.
- **Predicted vs. Actual Audit**: Compares persisted forecasts against actual observations at matching timestamps (`GET /api/predictions/audit`).

### Monitoring Dashboard & Analytics
- **Current Overview**: Representative station readings for `PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, `O3`, temperature, humidity, wind, and rainfall with honest `—` states for missing sensors.
- **Interactive Trend Charts**: Daily/weekly/monthly/hourly aggregations with pollutant selectors, CPCB compliance ratios, trend direction (`improving` / `worsening` / `stable`), peak & cleanest periods, and real Pearson correlations computed from database records.
- **Pollution Hotspots**: Real severity-ranked station hotspot detection (`GET /api/analytics/hotspots`) with adjustable AQI threshold slider and map teleport.
- **State-Wise & Multi-City Comparisons**: Live state aggregations (`GET /api/analytics/states`) and 2–5 city side-by-side current + historical comparisons (`GET /api/air-quality/compare`, `GET /api/air-quality/compare/history`) with date-range filters.

### India-Wide Location Experience & Map
- **36 States & Union Territories**: Searchable directory with autocomplete (`GET /api/locations/india/search`) and dynamic station coverage counts.
- **Interactive Leaflet Map**: Toggleable **AQI / PM2.5 / PM10** metric filters, state filter, category filter, subtle pulsing hotspot markers (respecting `prefers-reduced-motion`), and click-anywhere Open-Meteo coordinate queries.
- **Recent Searches & Favorites**: Persisted in `localStorage` and synced to user accounts when authenticated.

### Smart Alert Engine & Health Guidance
- **Event-Key Deduplication**: Prevents duplicate notifications for the same station/pollutant/severity event within 4-hour buckets.
- **Read / Dismiss / Acknowledge Workflow**: Separate actions (`PATCH /api/alerts/{id}/read`, `PATCH /api/alerts/{id}/dismiss`, `PATCH /api/alerts/{id}/acknowledge`, `POST /api/alerts/mark-all-read`) and configurable per-city pollutant rules (`GET/POST/DELETE /api/alerts/rules`, `POST /api/alerts/evaluate`).
- **Optional SMTP Email Delivery**: Automatically dispatches `Danger`/`Critical` alerts when `SMTP_HOST` and `SMTP_FROM_EMAIL` are configured in `backend/.env`; reports honest configuration state via `GET /api/alerts/notification-status`.
- **Health Advisories & Outdoor Windows**: CPCB-aligned precautions for general and sensitive groups, plus **best upcoming outdoor time windows** derived from the 24h ML forecast (`GET /api/health-recommendations?station_id=...`).

### Environmental Reports & User Experience
- **Downloadable PDF & CSV Reports**: Server-generated multi-page PDF 1.4 and CSV exports (`GET /api/reports/export`) with date-range filtering, compliance statistics, trend summary, and optional multi-city comparison sections.
- **Multi-User Auth & Admin Console**: PBKDF2-HMAC-SHA256 password hashing, HS256 JWT auth, user-scoped favorites/history/alert preferences, and RBAC-protected `/api/admin/*` routes.
- **Design & Accessibility**: Refined dark forest green, clean white, muted pista, and subtle cyan palette with light/dark theme toggle, responsive mobile sidebar drawer, route-level code splitting (`React.lazy`), error boundaries, loading skeletons, and `prefers-reduced-motion` support.

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2, SQLite (PostgreSQL-ready via `DATABASE_URL`) |
| **ML & Data** | scikit-learn (`HistGradientBoostingRegressor`, `RandomForestRegressor`, `ExtraTreesRegressor`, `Ridge`), pandas, NumPy, joblib |
| **Frontend** | React 19, TypeScript 6, Vite 8, Tailwind CSS 3, Recharts, Leaflet / react-leaflet, Three.js, Lucide Icons |
| **External APIs (optional / keyless)** | Open-Meteo Air Quality & Weather API, OpenStreetMap Nominatim |
| **Testing & Lint** | pytest, FastAPI TestClient, oxlint, TypeScript (`tsc -b`) |

---

## 4. Architecture Overview

```mermaid
flowchart LR
    UI["React 19 + Vite + TypeScript UI"] --> API["FastAPI REST API (/api)"]
    API --> AUTH["JWT Auth & RBAC"]
    API --> CACHE["In-Memory TTL Cache & Rate Limiter"]
    API --> DB[("SQLite / SQLAlchemy ORM")]
    API --> ML["ML Pipeline (preprocess / train / evaluate / predict)"]
    ML --> ART[("Versioned .joblib Artifacts")]
    API --> ALERTS["Alert Engine (dedup + rules + optional SMTP)"]
    API --> REPORT["PDF 1.4 & CSV Report Generator"]
    API --> EXT["Open-Meteo & Nominatim (on-demand)"]
```

---

## 5. Installation & Local Setup

### Prerequisites
- **Python 3.11+**
- **Node.js 20+**
- **Git**

### Backend Setup
```bash
cd backend
python -m venv venv

# Windows (PowerShell)
.\venv\Scripts\Activate.ps1
# Linux / macOS
source venv/bin/activate

pip install -r requirements.txt
copy .env.example .env   # Linux/macOS: cp .env.example .env
python -m app.db.seed
python -m app.ml.train
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
API docs are available at `http://localhost:8000/docs`.

### Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## 6. Environment Variables (`backend/.env`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `ENVIRONMENT` | No | `development` | Runtime environment name |
| `DATABASE_URL` | No | `sqlite:///.../airguard.db` | SQLAlchemy database connection URL |
| `SECRET_KEY` | Prod | dev placeholder | HS256 JWT signing secret |
| `RATE_LIMIT_PER_MINUTE` | No | `180` | Per-IP API rate limit |
| `ENABLE_BACKGROUND_REFRESH` | No | `true` | Periodic alert rule evaluation task |
| `SMTP_HOST` | No | `""` | SMTP server hostname (enables email alerts when set with `SMTP_FROM_EMAIL`) |
| `SMTP_PORT` | No | `587` | SMTP server port |
| `SMTP_USER` / `SMTP_PASSWORD` | No | `""` | Optional SMTP credentials |
| `SMTP_FROM_EMAIL` | No | `""` | Sender address for email notifications |
| `SMTP_USE_TLS` | No | `true` | Enable STARTTLS |
| `ALERT_EMAIL_RECIPIENTS` | No | `""` | Comma-separated default alert recipient emails |
| `OPENAQ_API_KEY`, `WEATHER_API_KEY`, `GOOGLE_MAPS_API_KEY` | No | `""` | Optional external provider keys |

Never commit `.env` files to version control.

---

## 7. REST API Summary

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | System health, active station count, model availability |
| `GET` | `/api/locations` | All monitored cities and stations |
| `GET` | `/api/locations/states` & `/api/locations/india/search` | 36 Indian states/UTs and keyword city search |
| `GET` | `/api/air-quality/current` | Latest readings, highest/cleanest stations, active alert count |
| `GET` | `/api/air-quality/summary` | Historical trends, summary stats, correlations, compliance & trend direction |
| `GET` | `/api/air-quality/compare` | Current multi-city comparison across all 6 pollutants |
| `GET` | `/api/air-quality/compare/history` | Aligned historical AQI/PM2.5 comparison for 2–5 cities |
| `GET` | `/api/analytics/hotspots` | Severity-ranked stations exceeding AQI threshold |
| `GET` | `/api/analytics/states` | State-wise pollution aggregation across India |
| `GET` | `/api/analytics/seasonal` | Seasonal air quality breakdown |
| `POST` | `/api/predictions/forecast` | Multi-horizon ML forecast (`horizon_hours`: 1–720) with quantile bands |
| `GET` | `/api/predictions/audit` | Predicted vs. actual audit for persisted forecasts |
| `GET` | `/api/models/metrics` | Active model evaluation metrics, residuals, feature importances |
| `GET` | `/api/models/versions` | List all saved model versions |
| `POST` | `/api/models/activate/{version}` | Switch active serving model version |
| `POST` | `/api/models/train` | Train a new model (`HistGradientBoosting`, `RandomForest`, `ExtraTrees`, `Ridge`) |
| `GET` | `/api/alerts` | Filterable alert feed (`include_dismissed`, `is_read`, `is_acknowledged`, `severity`) |
| `PATCH` | `/api/alerts/{id}/read` | Mark notification read |
| `PATCH` | `/api/alerts/{id}/dismiss` | Dismiss notification while preserving history |
| `PATCH` | `/api/alerts/{id}/acknowledge` | Acknowledge and mark alert read |
| `POST` | `/api/alerts/mark-all-read` | Bulk mark all unread alerts as read |
| `GET` | `/api/alerts/notification-status` | SMTP email notification configuration status |
| `GET/POST/DELETE` | `/api/alerts/rules` & `POST /api/alerts/evaluate` | Custom threshold rule management & evaluation |
| `GET` | `/api/health-recommendations` | CPCB health guidance + optional ML `best_outdoor_windows` (`station_id`) |
| `GET` | `/api/reports/export` | Download PDF or CSV report (`city_name`, `report_type`, `format`, `start_date`, `end_date`, `cities`) |
| `GET` | `/api/map/stations` | Station coordinates & pollutant payload for GIS map |
| `GET` | `/api/live-location/air-quality` & `/reverse` | Open-Meteo & Nominatim live coordinate lookups |
| `POST` | `/api/data/upload` | Validated CSV ingestion endpoint |
| `POST/GET/PATCH` | `/api/auth/*`, `/api/user/*`, `/api/admin/*` | Auth, personalization, and RBAC administration |

---

## 8. Running Tests & Builds

```bash
# Backend automated test suite (56 tests)
cd backend
.\venv\Scripts\python.exe -m pytest -v

# Frontend TypeScript check, production build & lint
cd frontend
npm run build
npm run lint
```

---

## 9. Screenshots

> Add screenshots of the deployed app in `docs/screenshots/` and link them here:
> - Overview Dashboard (Light & Dark Forest Themes)
> - Forecasting Studio (24h / 48h / 7-Day Quantile Bands)
> - Interactive AQI / PM2.5 / PM10 Map
> - Multi-City Comparison & Environmental Reports

---

## 10. Current Limitations & Future Improvements

- **Baseline Dataset vs. Live Feeds**: Bundled observations are synthetic (`sample_dataset`) for reproducible offline demos; connecting scheduled OpenAQ / CPCB official station ingestion pipelines would enable live government telemetry.
- **Persistence Baseline Metrics**: Existing pre-upgrade model artifacts only store mean baseline metrics; retraining once records Lag-1 and Lag-24 persistence baselines alongside residual histograms.
- **Database Migration Tooling**: Currently uses a lightweight idempotent startup migration helper (`app/db/migrations.py`); migrating to Alembic + PostgreSQL/TimescaleDB is recommended for large multi-node deployments.
- **Frontend Automated Tests**: Adding Vitest / React Testing Library and Playwright E2E checks would complement the 56 backend tests.
- **Real Per-Horizon Calibration**: Expanding conformal prediction calibration across distinct lead times (`+1h`, `+6h`, `+24h`, `+48h`, `+168h`) would further strengthen forecast uncertainty estimates.

---

## 11. License

This project is licensed under the [MIT License](LICENSE).
