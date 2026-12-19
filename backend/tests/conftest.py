import os

from collections.abc import Callable, Iterator

import pytest

os.environ["TESTING"] = "1"
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_current_user_id, get_db
from app.db.base import Base
from app.main import app
from app.services import auth_service

# Ensure model tables are registered on Base.metadata before create_all.
from app.models import member, room, user  # noqa: F401, E402


@pytest.fixture
def session_factory() -> Iterator[sessionmaker]:
    """Create an isolated in-memory DB and route app sessions to it."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    with factory() as db:
        auth_service.seed_users(db)

    def override_get_db() -> Iterator[Session]:
        db = factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    yield factory
    app.dependency_overrides.clear()


@pytest.fixture
def client(session_factory) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db_session(session_factory) -> Iterator[Session]:
    """A direct session to the same in-memory DB for row verification."""
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def logged_in(client) -> None:
    """Simulate an authenticated user by overriding the auth dependency."""
    app.dependency_overrides[get_current_user_id] = lambda: "u_demo1"
    yield
    app.dependency_overrides.pop(get_current_user_id, None)


@pytest.fixture
def login_as(client) -> Iterator[Callable[[str], None]]:
    """Return a setter that switches the current user ID to an arbitrary value."""

    def set_user(user_id: str) -> None:
        app.dependency_overrides[get_current_user_id] = lambda: user_id

    yield set_user
    app.dependency_overrides.pop(get_current_user_id, None)