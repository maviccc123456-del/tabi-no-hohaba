from datetime import datetime, time, timedelta

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.phases import PHASE_SELECTED, PHASE_TRAVELING
from app.core.plans import DAY_START_TIME
from app.models.live_event import LiveEvent
from app.models.member import Member
from app.models.room import Room
from app.models.user import User
from app.services import auth_service, seed_service
from app.services.plan_service import suggest_rest_spot

TRAVELING = PHASE_TRAVELING
SELECTED = PHASE_SELECTED


def _get_room_or_404(db: Session, room_id: str) -> Room:
    room = db.query(Room).filter_by(room_id=room_id).first()
    if room is None:
        raise AppError(
            404,
            "ROOM_NOT_FOUND",
            "このご招待は期限が過ぎています",
            f"room_id={room_id}",
        )
    return room


def _ordered_members(db: Session, room_id: str) -> list[Member]:
    return (
        db.query(Member)
        .filter_by(room_id=room_id)
        .order_by(Member.joined_at.asc())
        .all()
    )


def add_steps(db: Session, room_id: str, member_index: int | None, add_steps: int) -> list[int]:
    room = _get_room_or_404(db, room_id)
    if room.phase != TRAVELING:
        raise AppError(
            409, "ROOM_CLOSED", "先に当日モードに切り替えてください"
        )
    if add_steps < 0:
        raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")

    members = _ordered_members(db, room_id)
    if member_index is not None and (member_index < 0 or member_index >= len(members)):
        raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")

    if member_index is None:
        for member in members:
            member.cumulative_steps += add_steps
    else:
        members[member_index].cumulative_steps += add_steps

    db.commit()
    return [m.cumulative_steps for m in _ordered_members(db, room_id)]


def advance_clock(db: Session, room_id: str, advance_min: int) -> datetime:
    room = _get_room_or_404(db, room_id)
    if advance_min <= 0:
        raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")

    room.virtual_clock += advance_min
    if room.phase == SELECTED:
        room.phase = TRAVELING

    db.commit()
    return server_time(room)


def trigger_rest(db: Session, room_id: str) -> dict | None:
    """デモ用：休憩案内イベントを《何度でも》強制発火し、休憩案(action)を返す。"""
    room = _get_room_or_404(db, room_id)
    if room.phase != TRAVELING:
        raise AppError(
            409, "ROOM_CLOSED", "先に当日モードに切り替えてください"
        )
    action = suggest_rest_spot(room.area, _ordered_members(db, room_id))
    db.add(
        LiveEvent(
            room_id=room.room_id,
            type="rest_suggestion",
            message="そろそろ休憩しませんか",
            action=action,
            created_at=server_time(room),
        )
    )
    db.commit()
    return action


def _day_start() -> time:
    hh, mm = (int(x) for x in DAY_START_TIME.split(":"))
    return time(hh, mm)


def server_time(room: Room) -> datetime:
    start = datetime.combine(room.date, _day_start())
    return start + timedelta(minutes=room.virtual_clock)


def reset_all(db: Session) -> None:
    db.execute(delete(LiveEvent))
    db.execute(delete(Member))
    db.execute(delete(Room))
    db.query(User).delete()
    auth_service.seed_users(db)
    seed_service.seed_rooms(db)
    db.commit()
