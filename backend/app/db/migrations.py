import logging
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

logger = logging.getLogger("airguard.migrations")


def ensure_schema_migrations(engine: Engine) -> None:
    """
    Safely and idempotently add newly introduced columns to existing tables
    (important for existing SQLite databases created before schema upgrades).
    """
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    is_sqlite = engine.dialect.name == "sqlite"

    if "forecast_records" in tables:
        fc_cols = {col["name"] for col in inspector.get_columns("forecast_records")}
        fc_additions = [
            ("predicted_no2", "FLOAT"),
            ("predicted_so2", "FLOAT"),
            ("predicted_co", "FLOAT"),
            ("predicted_o3", "FLOAT"),
        ]
        with engine.begin() as conn:
            for col_name, col_type in fc_additions:
                if col_name not in fc_cols:
                    conn.execute(text(f"ALTER TABLE forecast_records ADD COLUMN {col_name} {col_type}"))
                    logger.info("Added column forecast_records.%s", col_name)

    if "alert_records" not in tables:
        return

    existing_cols = {col["name"] for col in inspector.get_columns("alert_records")}

    additions = [
        ("health_recommendation", "TEXT"),
        ("event_key", "VARCHAR(180)"),
        ("is_read", "BOOLEAN DEFAULT 0" if is_sqlite else "BOOLEAN DEFAULT FALSE"),
        ("read_at", "DATETIME" if is_sqlite else "TIMESTAMP"),
        ("is_dismissed", "BOOLEAN DEFAULT 0" if is_sqlite else "BOOLEAN DEFAULT FALSE"),
        ("dismissed_at", "DATETIME" if is_sqlite else "TIMESTAMP"),
    ]

    with engine.begin() as conn:
        for col_name, col_type in additions:
            if col_name not in existing_cols:
                conn.execute(text(f"ALTER TABLE alert_records ADD COLUMN {col_name} {col_type}"))
                logger.info("Added column alert_records.%s", col_name)

        # Backfill read/dismissed booleans for legacy rows created prior to migration
        conn.execute(
            text(
                "UPDATE alert_records SET is_read = is_acknowledged "
                "WHERE is_read IS NULL"
            )
        )
        conn.execute(
            text(
                "UPDATE alert_records SET is_dismissed = 0 "
                "WHERE is_dismissed IS NULL"
            )
        )
        if is_sqlite:
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_alert_records_event_key "
                    "ON alert_records (event_key)"
                )
            )
