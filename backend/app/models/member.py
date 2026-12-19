from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Member(Base):
    __tablename__ = "members"
    __table_args__ = (
        UniqueConstraint("room_id", "user_id", name="uq_members_room_user"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, nullable=False)
    room_id: Mapped[str] = mapped_column(
        String, ForeignKey("rooms.room_id"), nullable=False
    )
    is_organizer: Mapped[bool] = mapped_column(Boolean, nullable=False)
    constraint: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    cumulative_steps: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    joined_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
