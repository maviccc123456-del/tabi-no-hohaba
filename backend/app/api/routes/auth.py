from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.config import get_settings
from app.core.errors import AppError
from app.schemas.auth import (
    LoginRequest,
    LoginResponse,
    LogoutResponse,
    SessionResponse,
    UsersResponse,
)
from app.services import auth_service

router = APIRouter()

SESSION_COOKIE = get_settings().session_cookie


@router.get("/users", response_model=UsersResponse)
def list_users() -> UsersResponse:
    """Return the demo accounts so the login screen is driven by data, not code."""
    users = auth_service.list_demo_users_json()
    return UsersResponse(users=users)


@router.post("/login", response_model=LoginResponse)
def login(
    body: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> LoginResponse:
    user = auth_service.get_user_by_id(db, body.user_id)
    if user is None:
        raise AppError(
            status_code=404,
            code="USER_NOT_FOUND",
            message="このユーザーが見つかりません",
        )
    response.set_cookie(
        key=SESSION_COOKIE,
        value=user.user_id,
        httponly=True,
        samesite="lax",
        path="/",
    )
    return LoginResponse(user_id=user.user_id, display_name=user.display_name)


@router.get("/session", response_model=SessionResponse)
def session(
    request: Request,
    db: Session = Depends(get_db),
) -> SessionResponse:
    user_id = request.cookies.get(SESSION_COOKIE)
    if not user_id:
        return SessionResponse(authenticated=False)
    user = auth_service.get_user_by_id(db, user_id)
    if user is None:
        return SessionResponse(authenticated=False)
    return SessionResponse(
        authenticated=True,
        user_id=user.user_id,
        display_name=user.display_name,
        has_profile=False,
    )


@router.post("/logout", response_model=LogoutResponse)
def logout(response: Response) -> LogoutResponse:
    response.delete_cookie(SESSION_COOKIE, path="/")
    return LogoutResponse(ok=True)