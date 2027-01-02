import asyncio
import logging
import time
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.rate_limit import rate_limiter
from app.db.database import engine, Base, SessionLocal
from app.db.migrations import ensure_schema_migrations
from app.api.endpoints import router as api_router
from app.api.auth_endpoints import router as auth_router
from app.api.admin_endpoints import router as admin_router
from app.db.seed import seed_database, seed_default_users
from app.models.models import City, SystemActivityLog
from app.services.alert_service import evaluate_alert_rules

logging.basicConfig(
    level=logging.INFO if not settings.DEBUG else logging.DEBUG,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("airguard")

# Ensure database schema tables and migrated columns exist on import
Base.metadata.create_all(bind=engine)
ensure_schema_migrations(engine)


async def _background_alert_monitor():
    """Periodic background job that evaluates active alert rules every 15 minutes."""
    while True:
        try:
            await asyncio.sleep(900)
            db = SessionLocal()
            try:
                evaluate_alert_rules(db)
            finally:
                db.close()
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning("Background alert evaluation error: %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = SessionLocal()
    try:
        if db.query(City).count() == 0:
            logger.info("Empty database detected; seeding initial stations and observations.")
            seed_database(db)
        else:
            seed_default_users(db)
    except Exception as exc:
        logger.warning("Startup seed check skipped/failed: %s", exc)
    finally:
        db.close()

    bg_task = None
    if settings.ENABLE_BACKGROUND_REFRESH:
        bg_task = asyncio.create_task(_background_alert_monitor())

    yield

    if bg_task:
        bg_task.cancel()
        try:
            await bg_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=(
        "Production-grade intelligent urban pollution prediction and environmental "
        "monitoring platform supporting Indian cities."
    ),
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)


@app.middleware("http")
async def rate_limit_and_timing_middleware(request: Request, call_next):
    path = request.url.path
    # Exempt health checks and OpenAPI docs from rate limiting
    if path.startswith("/api") and path != "/api/health":
        client_ip = request.client.host if request.client else "unknown"
        allowed, retry_after = rate_limiter.allow(client_ip)
        if not allowed:
            rate_limiter.record_response(429)
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please retry shortly."},
                headers={"Retry-After": str(retry_after)},
            )

    request_id = uuid.uuid4().hex[:8]
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.2f}"
    response.headers["X-Request-ID"] = request_id
    rate_limiter.record_response(response.status_code)
    if path.startswith("/api") and path != "/api/health":
        logger.info(
            "api_request id=%s method=%s path=%s status=%d duration_ms=%.2f",
            request_id,
            request.method,
            path,
            response.status_code,
            elapsed_ms,
        )
    return response


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "error": "ValidationError",
            "detail": exc.errors(),
            "path": request.url.path,
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled server error at %s: %s", request.url.path, exc)
    db = SessionLocal()
    try:
        db.add(SystemActivityLog(
            level="ERROR",
            category="API",
            action=f"Unhandled error on {request.method} {request.url.path}",
            details=str(exc)[:500],
        ))
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()

    return JSONResponse(
        status_code=500,
        content={"error": "InternalServerError", "detail": "An unexpected server error occurred."},
    )


# CORS setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS if settings.BACKEND_CORS_ORIGINS else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_STR)
app.include_router(auth_router, prefix=settings.API_V1_STR)
app.include_router(admin_router, prefix=settings.API_V1_STR)


@app.get("/")
def root():
    return {
        "message": f"Welcome to {settings.PROJECT_NAME} API",
        "version": settings.VERSION,
        "docs_url": "/docs",
        "api_v1_prefix": settings.API_V1_STR,
    }
