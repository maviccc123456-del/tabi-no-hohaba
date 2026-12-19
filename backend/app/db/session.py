from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings

settings = get_settings()

# SQLite refuses cross-thread use by default, but FastAPI serves requests from
# a thread pool, so the check has to be relaxed for the file-based database.
connect_args = (
    {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
)

engine = create_engine(settings.database_url, connect_args=connect_args)

# The live-mode frontend polls GET /live frequently, so SQLite WAL mode is
# enabled to prevent "database is locked" errors from concurrent reads/writes.
if settings.database_url.startswith("sqlite"):
    with engine.connect() as conn:
        conn.execute(text("PRAGMA journal_mode=WAL"))
        conn.commit()

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
