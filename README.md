# SmartCity AirGuard AI — Smart City Air Intelligence Platform

**Production-Grade Environmental Monitoring, Multi-Pollutant ML Forecasting, Anomaly Detection & Geospatial Intelligence for Indian Cities**

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%200.110+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%208-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript%206-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Scikit-Learn](https://img.shields.io/badge/ML-Scikit--Learn%201.4+-F7931E?logo=scikitlearn&logoColor=white)](https://scikit-learn.org)
[![CPCB NAQI](https://img.shields.io/badge/Standard-CPCB%20NAQI%20India-0F6E4A)](https://cpcb.nic.in)
[![Tests](https://img.shields.io/badge/Backend%20Tests-62%20Passing-10B981)](backend/app/tests)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

---

## 1. Project Overview

**SmartCity AirGuard AI** is a full-stack Smart City Environmental Intelligence platform built on **FastAPI**, **React 19**, **TypeScript 6**, **SQLAlchemy 2**, and **scikit-learn**. It monitors, explains, and forecasts air quality across Indian cities and municipal monitoring zones using statutory **CPCB National Air Quality Index (NAQI)** sub-index breakpoints across all six criteria pollutants (`PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, and `O3`).

### Honest Data Provenance
Every telemetry screen, chart, and report explicitly surfaces its underlying data source—never disguising simulated or baseline data as live government sensor feeds:
- **Sample Baseline Database (`sample_dataset`)**: `backend/airguard.db` contains **48 Indian cities**, **111 monitoring station entries**, and **273,102 hourly observations** (`2026-07-17 09:00` to `2026-11-07 09:00`) reflecting realistic diurnal, seasonal, and meteorological dispersion patterns for reproducible offline benchmarking.
- **CSV Data Ingestion (`/api/data/upload`)**: Validates, deduplicates, checks physical plausibility bounds, and recalculates CPCB NAQI sub-indices on real monitoring CSV uploads (`data_source = csv_upload`).
- **On-Demand Live Atmospheric Queries**: `/api/live-location/air-quality` and `/api/air-quality/live-city` query the keyless **Open-Meteo Air Quality & Weather API** (explicitly labeled modeled reanalysis) alongside **OpenStreetMap Nominatim** reverse geocoding.

---

## 2. Main Features

### Advanced AI / ML Intelligence
- **Multi-Horizon All-Pollutant Forecasting**: Recursive ML forecasting across **24h, 48h, 72h, 7 days (168h), and 30 days (720h)** predicting composite `AQI` plus `PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, and `O3` with **10th–90th percentile confidence bands** (`POST /api/predictions/forecast`).
- **Explainable AI (XAI)**: Per-station local permutation sensitivity against training baselines (`explainability` factors showing signed `+/-` AQI delta) alongside global permutation feature importances (`GET /api/predictions/explain`, `GET /api/models/metrics`).
- **Anomaly & Spike Detection**: Causal rolling 72-hour Z-score (`|z| >= 2.5`), 1-hour AQI jump (`>= 50`), and multivariate `IsolationForest` outlier detection (`GET /api/analytics/anomalies`).
- **Station Backtesting & Prediction Audit**: Compares out-of-sample walk-forward predictions (`GET /api/predictions/backtest`) and persisted historical forecast records (`GET /api/predictions/audit`) directly against observed AQI.
- **ML Evaluation & Model Registry**: Chronological train/test validation (`MAE`, `RMSE`, `R²`, `MAPE`), 3-fold `TimeSeriesSplit` cross-validation, 4-regressor benchmarking (`GET /api/models/comparison`), and versioned `.joblib` hot-swapping.

### Smart City Modules & Analytics
- **Interactive India GIS Map**: Toggleable **Stations (111)** vs **Cities (48)** granularity, heatmap radius circles, AQI / PM2.5 / PM10 metric switching, state & category filtering, and click-anywhere Open-Meteo coordinate inspection.
- **Zone-Aware Pollution Hotspots**: Classifies stations into **Industrial**, **Traffic & Commercial**, and **Green & Residential** clusters (`GET /api/analytics/zone-insights`), paired with severity-ranked hotspots (`GET /api/analytics/hotspots`) and anomaly spikes.
- **Historical Pollution Analytics**: Custom date-range filters, daily **Historical Pollution Calendar**, CPCB exceedance ratios, weather-vs-AQI scatter & Pearson correlation matrix (`PM2.5`, `PM10`, `NO2`, `Wind Speed`, `Humidity`, `Temperature`, `Rainfall`).
- **Multi-City Comparison & Scoreboard**: Side-by-side current & historical comparisons across all 6 pollutants plus cleanest vs most-polluted city rankings.
- **Health Precautions & Outdoor Windows**: Sensitivity-tailored CPCB health advisories paired with ML-forecasted cleanest outdoor activity hours (`GET /api/health-recommendations`).
- **Reports, Digests & Alerts**: Daily & 7-day rolling environmental digests, downloadable multi-page **PDF 1.4** and **CSV** exports (`GET /api/reports/export`), event-key deduplicated alerts, custom threshold rule engine, toast feedback, and optional SMTP email delivery.

### Five Curated Themes & Responsive UI
Includes instant CSS-variable theming across **Light and Dark** modes with `localStorage` persistence:
1. **Midnight Forest** — Deep forest charcoal and matte emerald (default dark)
2. **Arctic Intelligence** — Crisp slate white and clinical cyan (default light)
3. **Earth Mode** — Warm parchment, natural pista, and botanical green (light)
4. **Midnight Blue** — Deep maritime navy and azure teal (dark)
5. **High Contrast** — High-visibility WCAG-oriented dark surface with bright accents

---

## 3. Architecture Diagram

```mermaid
flowchart LR
    UI["React 19 + TypeScript 6 + Vite 8\n(5 Themes, Leaflet GIS, Recharts, Three.js)"]
    -->|"/api REST + JWT Bearer"| API["FastAPI App & Middleware\n(Rate Limiter, X-Request-ID, CORS)"]

    API --> CACHE["In-Memory TTL Cache (api_cache)"]
    API --> AUTH["PBKDF2-HMAC-SHA256 Auth & RBAC"]
    API --> DB[("SQLite / SQLAlchemy 2 ORM\n273,102+ Hourly Obs")]

    subgraph ML["scikit-learn ML Pipeline"]
        PREP["Causal Cleaning & Physical Bounds\nLag / Rolling / Cyclical Features"]
        TRAIN["Chronological Split + 3-Fold TimeSeriesSplit\n7 Regressors: AQI + PM2.5/PM10/NO2/SO2/CO/O3"]
        INF["Forecasting + Quantile Bands\n+ Local XAI & Walk-Forward Backtest"]
        PREP --> TRAIN --> ART[("Versioned .joblib\n+ model_evaluation_report.json")] --> INF
    end

    API --> ML
    API --> ANOM["Anomaly & Zone Insights Engine\n(Rolling Z-Score, IsolationForest)"]
    API --> ALERTS["Alert Rule Engine & Deduplicator\n(Optional SMTP Delivery)"]
    API --> REPORTS["PDF 1.4 & CSV Generator"]
    API --> EXT["Open-Meteo Air Quality + Nominatim GIS"]
```

---

## 4. Technology Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Backend API** | Python 3.11+, FastAPI >= 0.110, Uvicorn, Pydantic v2, pydantic-settings, SQLAlchemy >= 2.0, SQLite (`DATABASE_URL` configurable) |
| **AI / ML & Analytics** | scikit-learn >= 1.4 (`HistGradientBoostingRegressor`, `RandomForestRegressor`, `ExtraTreesRegressor`, `Ridge`, `IsolationForest`), pandas, NumPy, joblib |
| **Frontend UI** | React 19, TypeScript 6, Vite 8, Tailwind CSS 3.4, Recharts 3.10, Leaflet / react-leaflet 5, Three.js, Lucide React |
| **External Data** | Open-Meteo Air Quality & Weather API, OpenStreetMap Nominatim, Esri World Imagery / Dark Gray Canvas |
| **Quality & Testing** | pytest 9, FastAPI TestClient, TypeScript (`tsc -b`), oxlint |

---

## 5. Installation Instructions

### Prerequisites
- **Python 3.11+** (tested with Python 3.13)
- **Node.js 20+** and **npm**
- **Git**

### Backend Setup
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1        # Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env             # Linux/macOS: cp .env.example .env

# Initialize database & train versioned AQI + 6-pollutant ML models
python -m app.db.seed
python -m app.ml.train

# Start API server
.\venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
```
Interactive Swagger / OpenAPI docs: `http://127.0.0.1:8000/docs`

### Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173` (Vite proxies `/api` requests to `http://localhost:8000`).

---

## 6. Environment Configuration (`backend/.env`)

All configuration fields are defined in `backend/app/core/config.py` and documented in `backend/.env.example`:

| Variable | Required | Default | Purpose |
| :--- | :---: | :--- | :--- |
| `ENVIRONMENT` | No | `development` | Environment label (`development` / `production`) |
| `DEBUG` | No | `true` | Verbose server diagnostics toggle |
| `DATABASE_URL` | No | `sqlite:///.../backend/airguard.db` | SQLAlchemy database URI |
| `SECRET_KEY` | Prod | Dev placeholder | HS256 JWT signing secret |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `10080` | JWT expiration window (7 days default) |
| `RATE_LIMIT_PER_MINUTE` | No | `180` | Sliding-window IP rate limit |
| `ENABLE_BACKGROUND_REFRESH` | No | `true` | Background periodic alert evaluation loop |
| `SMTP_HOST` | No | `""` | SMTP host for critical/danger alert emails |
| `SMTP_PORT` | No | `587` | SMTP server port |
| `SMTP_USER` / `SMTP_PASSWORD` | No | `""` | Optional SMTP auth credentials |
| `SMTP_FROM_EMAIL` | No | `""` | Sender email (enables delivery alongside `SMTP_HOST`) |
| `SMTP_USE_TLS` | No | `true` | STARTTLS toggle |
| `ALERT_EMAIL_RECIPIENTS` | No | `""` | Comma-separated fallback recipient list |
| `OPENAQ_API_KEY`, `WEATHER_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_MAPS_API_KEY` | No | `""` | Optional third-party integration keys |

Never commit `backend/.env` or secrets to git.

---

## 7. Dataset Information & Limitations

### Dataset Scope
- **Seeded Baseline**: `273,102` hourly rows across **48 Indian cities** and **111 stations** (`2026-07-17 09:00:00` – `2026-11-07 09:00:00`).
- **Features Recorded**: `aqi`, `pm25`, `pm10`, `no2`, `so2`, `co`, `o3`, `temperature`, `humidity`, `wind_speed`, `rainfall`, and `data_source`.
- **Station Zone Clusters**: Station metadata covers urban hubs, industrial estates (20 stations), traffic/commercial corridors (69 stations), and residential/green zones (22 stations).

### Limitations
- Bundled baseline telemetry is synthetic (`sample_dataset`) for deterministic evaluation without external API keys; it should not be interpreted as live CPCB regulatory station readings.
- Live Open-Meteo readings (`/api/live-location/air-quality`, `/api/air-quality/live-city`) use atmospheric dispersion reanalysis models rather than physical ground monitors.
- Station zone classification (`zone_insights_service.py`) infers `Industrial`, `Traffic & Commercial`, and `Green & Residential` categories from station naming patterns when explicit zoning metadata is unavailable.

---

## 8. ML Model Explanation & Verified Evaluation

### Leakage-Free Preprocessing & Feature Engineering (`app/ml/preprocessing.py`)
1. **Strict Causal Cleaning**: Duplicate `(station_id, timestamp)` records removal, negative pollutant clamping, and physical upper-bound sanitization (`aqi <= 1000`, `pm25 <= 1200`, `pm10 <= 2000`, etc.) before feature engineering. Dropouts up to `3h` are forward-filled strictly causally within each station—never looking forward.
2. **Engineered Time-Series Features (`19` features)**:
   - Autoregressive lags: `aqi_lag_1`, `aqi_lag_6`, `aqi_lag_12`, `aqi_lag_24`, `pm25_lag_1`, `pm25_lag_24`
   - Causal rolling statistics: `aqi_roll_mean_6`, `aqi_roll_mean_24`, `aqi_roll_std_24`
   - Cyclical temporal encodings: `hour_sin`, `hour_cos`, `month_sin`, `month_cos`, `day_of_week`
   - Meteorology & station identity: `temperature`, `humidity`, `wind_speed`, `rainfall`, `station_id`
3. **Zero Data Leakage**: Chronological `80% / 20%` split at `2026-10-18 02:00:00` (`216,270` train / `54,168` test samples). Weather imputation medians and permutation baselines are computed exclusively on the training split.

### Verified Metrics (`v_20270102_103001` in `model_evaluation_report.json`)
- **Primary Model (`HistGradientBoosting` AQI)**:
  - Held-out `MAE`: **17.91** | `RMSE`: **24.69** | `R²`: **0.9382** | `MAPE`: **10.31%**
  - Beats **Mean Baseline** (`MAE 115.12`) by **+84.44%**, **Lag-1 Persistence** (`MAE 37.17`) by **+51.82%**, and **Lag-24 Seasonal Persistence** (`MAE 28.52`) by **+37.22%**
  - **3-Fold `TimeSeriesSplit` CV**: `MAE 26.53 ± 19.21`, `RMSE 37.89`, `R² 0.6354`
- **Dedicated Pollutant Sub-Models (`HistGradientBoosting`)**:
  - `PM2.5`: MAE `8.20`, RMSE `11.58`, R² `0.9435`
  - `PM10`: MAE `20.70`, RMSE `27.95`, R² `0.9072`
  - `NO2`: MAE `3.21`, RMSE `4.03`, R² `0.7924`
  - `SO2`: MAE `2.28`, RMSE `3.01`, R² `0.7345`
  - `CO`: MAE `0.08`, RMSE `0.10`, R² `0.7805`
  - `O3`: MAE `2.39`, RMSE `3.00`, R² `0.9596`
- **4-Model Benchmark Comparison (Chronological 80,000-row Subsample)**:
  - `HistGradientBoosting`: MAE `17.58`, RMSE `24.23`, R² `0.9405`, Fit Time `0.54s`
  - `RandomForest`: MAE `18.51`, RMSE `25.72`, R² `0.9330`, Fit Time `6.25s`
  - `ExtraTrees`: MAE `18.63`, RMSE `25.85`, R² `0.9324`, Fit Time `2.04s`
  - `Ridge`: MAE `26.04`, RMSE `35.38`, R² `0.8733`, Fit Time `0.08s`

---

## 9. API Endpoints

| Category | Method & Path | Description |
| :--- | :--- | :--- |
| **System & Locations** | `GET /api/health`, `/api/locations`, `/api/locations/states`, `/api/locations/states/{state_name}/cities`, `/api/locations/india/search`, `/api/locations/india/all-states` | System status, 48 monitored cities, 111 stations, and 36 Indian states/UTs lookup |
| **Monitoring & Live GIS** | `GET /api/air-quality/current`, `/api/map/stations`, `/api/air-quality/nearby`, `/api/live-location/air-quality`, `/api/live-location/search`, `/api/live-location/reverse`, `/api/air-quality/live-city`, `/api/globe/points` | Current readings, GIS markers, reverse geocoding, and on-demand Open-Meteo reanalysis queries |
| **AI / ML Forecasting** | `POST /api/predictions/forecast`, `GET /api/predictions/explain`, `GET /api/predictions/backtest`, `GET /api/predictions/audit`, `GET /api/predictions/history` | All-pollutant multi-horizon forecasts (1–720h), XAI factor drivers, walk-forward backtests, and prediction audits |
| **ML Registry & Training** | `POST /api/models/train`, `GET /api/models/metrics`, `GET /api/models/comparison`, `GET /api/models/versions`, `POST /api/models/activate/{version}` | Train regressors, inspect CV & 6-pollutant metrics, benchmark 4 models, and swap versions |
| **Analytics & Anomalies** | `GET /api/air-quality/summary`, `/api/air-quality/compare`, `/api/air-quality/compare/history`, `/api/analytics/hotspots`, `/api/analytics/anomalies`, `/api/analytics/zone-insights`, `/api/analytics/seasonal`, `/api/analytics/states`, `/api/scoreboard` | Historical date-range summaries, anomaly/spike detection, industrial/traffic/green zone breakdown, weather correlation, city comparisons |
| **Health, Atmospheric & Travel** | `GET /api/health-recommendations`, `/api/ai/insights`, `/api/atmospheric/inversion`, `/api/travel/route-analysis`, `/api/streetview/metadata` | Sensitivity-aware precautions, forecasted outdoor windows, inversion risk, inter-city travel air index |
| **Alerts & Threshold Rules** | `GET /api/alerts`, `PATCH /api/alerts/{id}/acknowledge\|read\|dismiss`, `POST /api/alerts/mark-all-read`, `GET /api/alerts/notification-status`, `GET/POST/DELETE /api/alerts/rules`, `POST /api/alerts/evaluate` | Event-key deduplicated alerts, custom rules CRUD, evaluation, optional SMTP status |
| **Reports & Data** | `GET /api/reports/export`, `/api/data/export`, `POST /api/data/upload` | Validated CSV ingestion and server-generated PDF 1.4 & CSV report exports |
| **Auth, Profile & Admin** | `/api/auth/*`, `/api/user/favorites`, `/api/user/history`, `/api/user/alert-preferences`, `/api/admin/*` | JWT authentication, user preferences, and role-protected administration routes |

---

## 10. Verification & Screenshots

All backend tests (`62 passed` via `pytest -v`), frontend TypeScript compilation (`tsc -b`), Vite production bundle (`vite build`), and linter (`oxlint` — 0 errors) pass cleanly. Live browser verification across desktop (`1440x900`) and mobile (`390x844`) viewports confirmed interactive functionality, zero console errors, and `localStorage` theme persistence across:
- **Overview Dashboard** (Composite AQI, PM2.5/PM10 expandable cards, category distribution, city comparison, 72h forecast preview, alerts)
- **Multi-Theme System** (`Midnight Forest`, `Arctic Intelligence` Light, `Earth Mode` Light, `Midnight Blue`, `High Contrast`)
- **AI Forecasting & Explainability** (24h/48h/72h/7-day horizons, 6 pollutant series, XAI drivers, walk-forward backtest)
- **Historical Analytics & Model Performance** (Pollution Calendar, Anomaly & Spike Detection, Weather Correlation, TimeSeriesSplit CV, 4-Model Benchmark)
- **Interactive India Map & Pollution Hotspots** (Stations/Cities toggle, Esri Dark Gray & OSM basemaps, zone breakdown)
- **Alerts, Health Guidance & Reports Export** (Threshold rules, sensitivity advisories, Daily/Weekly Digests, CSV/PDF exports)

> Add deployment screenshots to `docs/screenshots/` for visual showcase hosting if publishing static preview artifacts.

---

## 11. Running Automated Tests & Builds

```powershell
# Backend test suite (62 tests)
cd backend
.\venv\Scripts\python.exe -m pytest -v

# Frontend TypeScript check, production build & lint
cd frontend
npm run build
npm run lint
```

---

## 12. Future Improvements

- **Live Telemetry Pipelines**: Connect scheduled CPCB / OpenAQ ingestion workers with persistent Redis caching for multi-worker deployments.
- **PostgreSQL + TimescaleDB & Alembic**: Migrate continuous time-series tables to TimescaleDB hypertables managed with Alembic migrations.
- **Conformal Per-Horizon Uncertainty Calibration**: Compute lead-time-specific nonconformity quantiles (`+6h`, `+24h`, `+72h`, `+168h`) for tighter multi-day prediction intervals.
- **Frontend E2E Suite**: Add Vitest + Playwright component and visual regression tests alongside backend `pytest` coverage.

---

## 13. License

Licensed under the [MIT License](LICENSE).
