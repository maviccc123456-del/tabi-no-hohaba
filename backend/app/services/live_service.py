from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.phases import PHASE_TRAVELING
from app.models.live_event import LiveEvent
from app.models.member import Member
from app.models.room import Room
from app.schemas.room import ConstraintAnswer
from app.services import mock_service
from app.services.plan_service import suggest_rest_spot

COOLDOWN_SEC = 60
PACE_GAP_STEPS = 800
STEPS_PER_WALK_MIN = 100
PRIORITY = {
    "heat_warning": 0,
    "pace_gap": 1,
    "rest_suggestion": 2,
    "weather_change": 3,
}
MESSAGES = {
    "pace_gap": "少し間隔が開いています",
    "rest_suggestion": "そろそろ休憩しませんか",
}


def _room_and_member(
    db: Session, room_id: str, user_id: str
) -> tuple[Room, Member]:
    room = db.scalar(select(Room).where(Room.room_id == room_id))
    member = db.scalar(
        select(Member).where(
            Member.room_id == room_id,
            Member.user_id == user_id,
        )
    )
    if room is None or member is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")
    if room.phase != PHASE_TRAVELING:
        raise AppError(409, "ROOM_CLOSED", "先に当日モードに切り替えてください")
    return room, member


def _parse_since(since: str | None) -> int:
    if since is None or since == "":
        return 0
    try:
        value = int(since)
    except ValueError as exc:
        raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください") from exc
    if value < 0:
        raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")
    return value


def _members(db: Session, room_id: str) -> list[Member]:
    return list(
        db.scalars(
            select(Member)
            .where(Member.room_id == room_id)
            .order_by(Member.joined_at.asc())
        )
    )


def _has_event(db: Session, room_id: str, event_type: str) -> bool:
    return (
        db.scalar(
            select(LiveEvent.id).where(
                LiveEvent.room_id == room_id,
                LiveEvent.type == event_type,
            )
        )
        is not None
    )


def _candidate_types(db: Session, room: Room, members: list[Member]) -> list[str]:
    candidates: list[str] = []
    steps = [member.cumulative_steps for member in members]
    if steps and max(steps) - min(steps) > PACE_GAP_STEPS:
        if not _has_event(db, room.room_id, "pace_gap"):
            candidates.append("pace_gap")

    answers = [
        member.constraint or ConstraintAnswer().model_dump() for member in members
    ]
    break_every_min = min(answer["break_every_min"] for answer in answers)
    walk_limit_min = min(answer["walk_limit_min"] for answer in answers)
    step_threshold = walk_limit_min * STEPS_PER_WALK_MIN
    rest_due = room.virtual_clock >= break_every_min or any(
        step_count > step_threshold for step_count in steps
    )
    if rest_due and not _has_event(db, room.room_id, "rest_suggestion"):
        candidates.append("rest_suggestion")
    return candidates


def _create_event_if_due(
    db: Session, room: Room, server_time: datetime, members: list[Member]
) -> None:
    latest = db.scalar(
        select(LiveEvent)
        .where(LiveEvent.room_id == room.room_id)
        .order_by(LiveEvent.id.desc())
        .limit(1)
    )
    if latest is not None:
        elapsed = (server_time - latest.created_at).total_seconds()
        if elapsed < COOLDOWN_SEC:
            return

    candidates = _candidate_types(db, room, members)
    if not candidates:
        return
    event_type = min(candidates, key=PRIORITY.__getitem__)
    action = None
    if event_type == "rest_suggestion":
        action = suggest_rest_spot(room.area, members)
    db.add(
        LiveEvent(
            room_id=room.room_id,
            type=event_type,
            message=MESSAGES[event_type],
            action=action,
            created_at=server_time,
        )
    )
    db.commit()


def get_live(
    db: Session, room_id: str, user_id: str, since: str | None
) -> tuple[datetime, list[LiveEvent], str, int, int]:
    since_id = _parse_since(since)
    room, current_member = _room_and_member(db, room_id, user_id)
    members = _members(db, room_id)
    server_time = mock_service.server_time(room)
    _create_event_if_due(db, room, server_time, members)

    events = list(
        db.scalars(
            select(LiveEvent)
            .where(
                LiveEvent.room_id == room_id,
                LiveEvent.id > since_id,
            )
            .order_by(LiveEvent.id.asc())
            .limit(1)
        )
    )
    next_since = str(events[-1].id) if events else str(since_id)
    return (
        server_time,
        events,
        next_since,
        current_member.cumulative_steps,
        max(room.virtual_clock, 0),
    )
