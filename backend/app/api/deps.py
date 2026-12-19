from collections.abc import Iterator

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.db.session import SessionLocal
from app.services import auth_service


def get_db() -> Iterator[Session]:
    """Yield a database session and close it once the request is done."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user_id(request: Request, db: Session = Depends(get_db)) -> str:
    """Resolve the current user ID from the session cookie, validated against users.

    The cookie must name a seeded user; otherwise the request is unauthorized.
    """
    user_id = request.cookies.get(get_settings().session_cookie)
    if not user_id:
        raise AppError(401, "NOT_AUTHENTICATED", "ログインしてください")
    user = auth_service.get_user_by_id(db, user_id)
    if user is None:
        raise AppError(401, "NOT_AUTHENTICATED", "ログインしてください")
    return user.user_id