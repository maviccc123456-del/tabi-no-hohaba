from datetime import date, datetime

from sqlalchemy import JSON, Date, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Room(Base):
    __tablename__ = "rooms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    room_id: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    invite_token: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    invite_code: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    title: Mapped[str | None] = mapped_column(String, nullable=True)
    date: Mapped[date] = mapped_column(Date, nullable=False)
    headcount: Mapped[int] = mapped_column(Integer, nullable=False)
    budget_per_person: Mapped[int] = mapped_column(Integer, nullable=False)
    area: Mapped[str | None] = mapped_column(String, nullable=True)
    activity: Mapped[str] = mapped_column(String, nullable=False)
    nights: Mapped[int] = mapped_column(Integer, nullable=False)
    phase: Mapped[str] = mapped_column(String, nullable=False)
    selected_plan_id: Mapped[str | None] = mapped_column(String, nullable=True)
    selected_timeline: Mapped[list | None] = mapped_column(JSON, nullable=True)
    purpose_places: Mapped[str | None] = mapped_column(String, nullable=True)
    purpose_activities: Mapped[str | None] = mapped_column(String, nullable=True)
    purpose_foods: Mapped[str | None] = mapped_column(String, nullable=True)
    virtual_clock: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
