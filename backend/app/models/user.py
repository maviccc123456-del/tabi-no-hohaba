from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class User(Base):
    """A user identity used for mock authentication.

    Demo accounts use no passwords. `user_id` is the public identifier (e.g. ``u_tanaka``).
    """

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(String(128))
    walk_limit_min: Mapped[int] = mapped_column(Integer, default=30, server_default="30")
    stairs_ok: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    toilet_frequent: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    hearing_support: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    break_every_min: Mapped[int] = mapped_column(Integer, default=90, server_default="90")
    tapped_parts: Mapped[list] = mapped_column(JSON, default=list, server_default="[]")
    source: Mapped[str] = mapped_column(String, default="tap", server_default="tap")
    trip_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    profile_updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)