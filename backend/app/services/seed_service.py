"""Seed demo rooms from ``data/rooms.json``.

Rooms are the shared demo asset that lets every phase (collecting /
confirmed / planning / selected / traveling / done) be shown without
clicking through the whole flow. The JSON file is the source of truth; this
module only maps it onto the ORM. For confirmed/beyond phases it computes the
``selected_timeline`` through the same ``plan_service.generate_plans`` used at
runtime, so seeded timelines are always valid.
"""

import json
import random
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path

from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.room import Room
from app.services import plan_service

_ROOMS_PATH = Path(__file__).resolve().parents[2] / "data" / "rooms.json"

_INVITE_EXPIRY_DAYS = 7


def load_seed_rooms() -> list[dict]:
    with _ROOMS_PATH.open(encoding="utf-8") as f:
        return json.load(f)


def _next_invite_code(db: Session) -> str:
    while True:
        code = f"{random.randrange(10**6):06d}"
        exists = db.query(Room).filter(Room.invite_code == code).first()
        if exists is None:
            return code


def _seed_room_timeline(db: Session, room: Room) -> None:
    """Backfill ``selected_timeline`` for a room that already selected a plan."""
    if room.selected_plan_id is None:
        return
    try:
        plans_data = plan_service.generate_plans(db, room)
    except Exception:
        return
    selected = next(
        (p for p in plans_data["plans"] if p["plan_id"] == room.selected_plan_id),
        None,
    )
    if selected is not None:
        room.selected_timeline = selected["timeline"]


def seed_rooms(db: Session) -> None:
    """Insert seed rooms and reconcile the membership of existing ones.

    Runs on startup and after ``_mock/reset``. New seed rooms are created from
    ``rooms.json``; rooms that already exist get their membership reconciled to
    match the JSON (missing members added, members no longer listed removed,
    ``is_organizer`` refreshed, ``selected_timeline`` recomputed). Only rooms
    named in ``rooms.json`` are touched -- manually created rooms are left
    alone.
    """
    now = datetime.now()
    for item in load_seed_rooms():
        room_id = item["room_id"]
        existing = db.query(Room).filter(Room.room_id == room_id).first()
        if existing is None:
            _create_room(db, item, now)
        else:
            _reconcile_room(db, existing, item, now)
    db.commit()


def _create_room(db: Session, item: dict, now: datetime) -> None:
    room_id = item["room_id"]
    room = Room(
        room_id=room_id,
        invite_token="inv_" + room_id + uuid.uuid4().hex[:12],
        invite_code=_next_invite_code(db),
        title=item.get("title"),
        date=_room_date(item),
        headcount=item["headcount"],
        budget_per_person=item["budget_per_person"],
        area=item["area"],
        activity=item["activity"],
        nights=item.get("nights", 0),
        phase=item["phase"],
        selected_plan_id=item.get("selected_plan_id"),
        purpose_places=_json_or_none(item.get("purpose", {}).get("places")),
        purpose_activities=_json_or_none(item.get("purpose", {}).get("activities")),
        purpose_foods=_json_or_none(item.get("purpose", {}).get("foods")),
        virtual_clock=item.get("virtual_clock_min", 0),
        expires_at=now + timedelta(days=_INVITE_EXPIRY_DAYS),
        created_at=now,
    )
    db.add(room)
    db.flush()
    _sync_members(db, room, item, now)
    if item.get("selected_plan_id") is not None:
        _seed_room_timeline(db, room)


def _reconcile_room(db: Session, room: Room, item: dict, now: datetime) -> None:
    """Reconcile an already-seeded room's membership to match ``rooms.json``.

    ``constraint`` on existing members is left untouched so a demo answer is
    never silently overwritten; it is set only when a member is newly added.
    """
    desired = {m["user_id"]: m for m in item.get("members", [])}
    current = {
        m.user_id: m for m in db.query(Member).filter(Member.room_id == room.room_id)
    }

    for user_id, member in desired.items():
        existing_member = current.get(user_id)
        if existing_member is None:
            db.add(
                Member(
                    user_id=user_id,
                    room_id=room.room_id,
                    is_organizer=member["is_organizer"],
                    cumulative_steps=member.get("cumulative_steps", 0),
                    constraint=member.get("constraint"),
                    joined_at=now + timedelta(minutes=len(current)),
                )
            )
        elif existing_member.is_organizer != member["is_organizer"]:
            existing_member.is_organizer = member["is_organizer"]

    for user_id, member in current.items():
        if user_id not in desired:
            db.delete(member)

    db.flush()

    if item.get("selected_plan_id") is not None:
        _seed_room_timeline(db, room)


def _room_date(item: dict) -> date:
    return date.today() + timedelta(days=item.get("date_offset_days", 0))


def _sync_members(db: Session, room: Room, item: dict, now: datetime) -> None:
    for order, member in enumerate(item.get("members", [])):
        db.add(
            Member(
                user_id=member["user_id"],
                room_id=room.room_id,
                is_organizer=member["is_organizer"],
                cumulative_steps=member.get("cumulative_steps", 0),
                constraint=member.get("constraint"),
                joined_at=now + timedelta(minutes=order),
            )
        )
    db.flush()


def _json_or_none(values: list | None) -> str | None:
    if values is None:
        return None
    return json.dumps(values, ensure_ascii=False)