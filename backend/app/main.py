from contextlib import asynccontextmanager
from collections.abc import AsyncIterator
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import auth, health, invites, live, mock, rooms, search
from app.core.config import get_settings
from app.core.errors import AppError
from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.services import auth_service, seed_service

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    if os.environ.get("TESTING"):
        yield
        return
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        auth_service.seed_users(db)
        seed_service.seed_rooms(db)
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan)


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"code": exc.code, "message": exc.message, "detail": exc.detail},
    )


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
app.include_router(search.router, prefix="/api/search")
app.include_router(auth.router, prefix="/api/auth")
app.include_router(invites.router, prefix="/api/invites")
app.include_router(mock.router, prefix="/api/_mock")
app.include_router(live.router, prefix="/api/rooms")
app.include_router(rooms.router, prefix="/api/rooms")
