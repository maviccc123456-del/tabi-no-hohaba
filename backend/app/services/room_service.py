import json
import random
from datetime import datetime, timedelta
from typing import Any
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.areas import AREA_CODES, area_name
from app.core.errors import AppError
from app.core.phases import (
    PHASE_COLLECTING,
    PHASE_CONFIRMED,
    PHASE_SELECTED,
    PLANS_READY_PHASES,
    PURPOSE_EDITABLE_PHASES,
    SELECTABLE_PHASES,
)
from app.core.plans import VALID_PLAN_IDS
from app.models.member import Member
from app.models.room import Room
from app.models.user import User
from app.schemas.room import (
    AreaPayload,
    AreaResponse,
    Booking,
    ConfirmResponse,
    ConstraintAnswer,
    ConstraintRequest,
    ConstraintResponse,
    MemberItem,
    MembersResponse,
    PurposePayload,
    PurposeResponse,
    ReviewRequest,
    ReviewResponse,
    RoomCreate,
    RoomDetailResponse,
    RoomSummaryItem,
    RoomsListResponse,
    SelectionResponse,
)
from app.services import plan_service

CONSTRAINT_MESSAGE = "回答をお預かりしました。内容は誰にも表示されません。"
BOOKING_MESSAGE = "デモのため、実際の予約や支払いは行われません。"
REVIEW_MESSAGE = "次回はもう少し短めにご提案します"
WALK_LIMIT_MIN = 5
WALK_LIMIT_MAX = 120
HARD_FACTOR = 0.85
EASY_FACTOR = 1.1


def _next_invite_code(db: Session) -> str:
    """Return an unused 6-digit numeric invite code (000000..999999)."""
    while True:
        code = f"{random.randrange(10**6):06d}"
        exists = db.query(Room).filter(Room.invite_code == code).first()
        if exists is None:
            return code


class RoomNotFoundError(Exception):
    """Raised when a room or its invite token cannot be found."""


class RoomFullError(Exception):
    """Raised when a room has reached its planned headcount."""


class RoomClosedError(Exception):
    """Raised when a room no longer accepts participants."""


def create_room(db: Session, current_user_id: str, data: RoomCreate) -> Room:
    """Create a room and register its creator as an organizer member."""
    now = datetime.now()
    room = Room(
        room_id="r_" + uuid4().hex[:12],
        invite_token="inv_" + uuid4().hex[:12],
        invite_code=_next_invite_code(db),
        title=data.title,
        date=data.date,
        headcount=data.headcount,
        budget_per_person=data.budget_per_person,
        area=data.area,
        activity=data.activity,
        nights=data.nights,
        phase=PHASE_COLLECTING,
        expires_at=now + timedelta(days=7),
        created_at=now,
    )
    member = Member(
        user_id=current_user_id,
        room_id=room.room_id,
        is_organizer=True,
        joined_at=now,
    )
    try:
        db.add(room)
        db.add(member)
        db.commit()
        db.refresh(room)
    except SQLAlchemyError:
        db.rollback()
        raise
    return room


def get_room_by_invite_token(db: Session, invite_token: str) -> Room:
    room = db.query(Room).filter(Room.invite_token == invite_token).one_or_none()
    if room is None:
        raise RoomNotFoundError
    return room


def get_invite_token_by_code(db: Session, invite_code: str) -> str:
    """Resolve a 6-digit code to an invite token, or raise RoomNotFoundError."""
    room = db.query(Room).filter(Room.invite_code == invite_code).one_or_none()
    if room is None:
        raise RoomNotFoundError
    return room.invite_token


def get_organizer_display_name(db: Session, room_id: str) -> str:
    display_name = (
        db.query(User.display_name)
        .join(Member, Member.user_id == User.user_id)
        .filter(Member.room_id == room_id, Member.is_organizer.is_(True))
        .scalar()
    )
    return display_name or "幹事"


def is_invite_valid(room: Room, now: datetime | None = None) -> bool:
    current_time = now or datetime.now()
    return room.phase == PHASE_COLLECTING and room.expires_at > current_time


def join_room(
    db: Session,
    room_id: str,
    invite_token: str,
    current_user_id: str,
) -> Member:
    room = db.query(Room).filter(Room.room_id == room_id).one_or_none()
    if room is None or room.invite_token != invite_token:
        raise RoomNotFoundError

    existing_member = (
        db.query(Member)
        .filter(
            Member.room_id == room_id,
            Member.user_id == current_user_id,
        )
        .one_or_none()
    )
    if existing_member is not None:
        return existing_member

    if not is_invite_valid(room):
        raise RoomClosedError

    joined_count = db.query(Member).filter(Member.room_id == room_id).count()
    if joined_count >= room.headcount:
        raise RoomFullError

    member = Member(
        user_id=current_user_id,
        room_id=room_id,
        is_organizer=False,
        joined_at=datetime.now(),
    )
    try:
        db.add(member)
        db.commit()
        db.refresh(member)
    except SQLAlchemyError:
        db.rollback()
        raise
    return member


def _count_answered(db: Session, room_id: str) -> int:
    """Count members in the room whose constraint is set."""
    return (
        db.scalar(
            select(func.count())
            .select_from(Member)
            .where(Member.room_id == room_id, Member.constraint.isnot(None))
        )
        or 0
    )


def _has_answered(db: Session, room_id: str, user_id: str) -> bool:
    """Whether the current user's constraint is already set."""
    membership = db.scalar(
        select(Member).where(
            Member.room_id == room_id, Member.user_id == user_id
        )
    )
    return membership is not None and membership.constraint is not None


def fold_group_constraint(members: list[Member]) -> dict:
    """Fold all members' constraints into a group constraint.

    3名未満は based_on のみ（個人が推測できるため）。畳み込み対象は全メンバー。
    未回答者は api.md 4-8 どおり既定値で扱う（ConstraintAnswer() の既定値で補完）。
    """
    total = len(members)
    if total < 3:
        return {"based_on": f"参加者{total}名の回答"}
    constraints = [
        m.constraint if m.constraint else ConstraintAnswer().model_dump()
        for m in members
    ]
    return {
        "max_walk_min": min(c["walk_limit_min"] for c in constraints),
        "stairs_ok": all(c["stairs_ok"] for c in constraints),
        "break_every_min": min(c["break_every_min"] for c in constraints),
        "toilet_priority": any(c["toilet_frequent"] for c in constraints),
        "based_on": f"参加者{total}名の回答",
    }


def save_constraint(
    db: Session, room_id: str, user_id: str, data: ConstraintRequest
) -> ConstraintResponse | None:
    """Save the requesting member's constraint anonymously.

    Returns None when the room is missing or the user is not a member (both 404).
    """
    room = db.scalar(select(Room).where(Room.room_id == room_id))
    if room is None:
        return None

    member = db.scalar(
        select(Member).where(
            Member.room_id == room_id, Member.user_id == user_id
        )
    )
    if member is None:
        return None

    user = db.scalar(select(User).where(User.user_id == user_id))

    profile_used = data.use_my_profile
    if profile_used:
        if user is None:
            answer = ConstraintAnswer()
        else:
            answer = ConstraintAnswer(
                walk_limit_min=user.walk_limit_min,
                stairs_ok=user.stairs_ok,
                toilet_frequent=user.toilet_frequent,
                hearing_support=user.hearing_support,
                break_every_min=user.break_every_min,
                tapped_parts=user.tapped_parts or [],
            )
    else:
        base = data.answers if data.answers is not None else ConstraintAnswer()
        answer = base.model_copy(
            update={"tapped_parts": data.tapped_parts or base.tapped_parts}
        )

    member.constraint = answer.model_dump()

    if data.save_to_profile and not profile_used and user is not None:
        user.walk_limit_min = answer.walk_limit_min
        user.stairs_ok = answer.stairs_ok
        user.toilet_frequent = answer.toilet_frequent
        user.hearing_support = answer.hearing_support
        user.break_every_min = answer.break_every_min
        user.tapped_parts = answer.tapped_parts
        user.source = data.source
        user.profile_updated_at = datetime.now()

    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    return ConstraintResponse(
        accepted=True,
        answered_count=_count_answered(db, room_id),
        message=CONSTRAINT_MESSAGE,
    )


def _get_purpose(room: Room) -> PurposePayload:
    """Return the room's saved purpose as a PurposePayload (empty arrays when unset)."""
    return PurposePayload(
        places=_load_json_list(room.purpose_places),
        activities=_load_json_list(room.purpose_activities),
        foods=_load_json_list(room.purpose_foods),
    )


def _load_json_list(raw: str | None) -> list[str]:
    """Parse a stored JSON-string list; return [] for NULL or invalid content."""
    if not raw:
        return []
    try:
        value: Any = json.loads(raw)
    except (ValueError, TypeError):
        return []
    if not isinstance(value, list):
        return []
    return [str(item) for item in value]


def get_room_members(db: Session, room_id: str, user_id: str) -> MembersResponse | None:
    """参加者の表示名一覧を返す。部屋か参加メンバーでなければ None（404）。

    （会員間で共有される参加者一覧表示のための**合意済みの匿名性緩和**。
    `docs/api.md` 4-x と worklog 2026-09-10 参照。回答・制約属性は返さない。）

    表示名のみで、誰が何を回答したかは一切出さない（原則3・4は維持）。
    """
    room = db.scalar(select(Room).where(Room.room_id == room_id))
    if room is None:
        return None

    membership = db.scalar(
        select(Member).where(Member.room_id == room_id, Member.user_id == user_id)
    )
    if membership is None:
        return None

    rows = (
        db.query(User.display_name)
        .join(Member, Member.user_id == User.user_id)
        .filter(Member.room_id == room_id)
        .order_by(Member.joined_at.asc())
        .all()
    )
    return MembersResponse(
        members=[MemberItem(display_name=name) for (name,) in rows]
    )


def _display_title(room: Room) -> str:
    """Return the room title, falling back to the area name. 行き先未定なら「新しい旅」."""
    display_area = area_name(room.area)
    if display_area is None:
        return room.title or "新しい旅"
    return room.title or f"{display_area}の旅"


def list_user_rooms(db: Session, user_id: str) -> RoomsListResponse:
    """Return the rooms the user participates in (organizer included).

    Ordered by the user's membership `joined_at` ascending (participation order).
    Each item exposes only a summary (`joined_count`), never the member roster,
    constraint answers, or user identifiers (anonymous survey principle).
    Rooms the user is not a member of are silently excluded (no 404).
    """
    memberships = (
        db.query(Member)
        .filter(Member.user_id == user_id)
        .order_by(Member.joined_at.asc())
        .all()
    )
    room_ids = [m.room_id for m in memberships]

    items: list[RoomSummaryItem] = []
    if room_ids:
        rooms = {
            r.room_id: r
            for r in db.query(Room).filter(Room.room_id.in_(room_ids)).all()
        }
        joined_counts = dict(
            db.query(Member.room_id, func.count())
            .filter(Member.room_id.in_(room_ids))
            .group_by(Member.room_id)
            .all()
        )
        for room_id in room_ids:
            room = rooms.get(room_id)
            if room is None:
                continue
            display_area = area_name(room.area)
            items.append(
                RoomSummaryItem(
                    room_id=room.room_id,
                    title=_display_title(room),
                    date=room.date,
                    area_name=display_area,
                    headcount=room.headcount,
                    joined_count=joined_counts.get(room_id, 0),
                    phase=room.phase,
                )
            )
    return RoomsListResponse(rooms=items)


def get_room_detail(db: Session, room_id: str, user_id: str) -> RoomDetailResponse | None:
    """Return room detail for the asking user, or None if room missing or user not a member."""
    room = db.scalar(select(Room).where(Room.room_id == room_id))
    if room is None:
        return None

    membership = db.scalar(
        select(Member).where(
            Member.room_id == room_id, Member.user_id == user_id
        )
    )
    if membership is None:
        return None

    joined_count = db.scalar(
        select(func.count()).select_from(Member).where(Member.room_id == room_id)
    )

    display_area = area_name(room.area)

    return RoomDetailResponse(
        room_id=room.room_id,
        title=_display_title(room),
        date=room.date,
        area_name=display_area,
        area=room.area,
        headcount=room.headcount,
        joined_count=joined_count,
        answered_count=_count_answered(db, room_id),
        is_organizer=membership.is_organizer,
        my_answered=_has_answered(db, room_id, user_id),
        plans_ready=room.phase in PLANS_READY_PHASES,
        selected_plan_id=room.selected_plan_id,
        selected_timeline=room.selected_timeline,
        phase=room.phase,
        purpose=_get_purpose(room),
        invite_code=room.invite_code if membership.is_organizer else None,
        invite_url=f"/invites/{room.invite_token}" if membership.is_organizer else None,
    )


def select_plan(
    db: Session, room_id: str, user_id: str, plan_id: str, add_rest_count: int = 0
) -> SelectionResponse:
    """Confirm a plan: set the room's selected plan and move it to `selected`.

    Only the organizer may confirm. Selecting again (re-selection) is allowed
    while the room is still in `selected`. Non-members are treated as 404 so
    the room's existence is not leaked.
    """
    room = db.scalar(select(Room).where(Room.room_id == room_id))
    if room is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")

    membership = db.scalar(
        select(Member).where(Member.room_id == room_id, Member.user_id == user_id)
    )
    if membership is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")
    if not membership.is_organizer:
        raise AppError(403, "NOT_ORGANIZER", "この操作は幹事の方のみ行えます")

    if room.phase not in SELECTABLE_PHASES:
        raise AppError(422, "NOT_CONFIRMED", "先にメンバーを確定してください")

    if plan_id not in VALID_PLAN_IDS:
        raise AppError(400, "INVALID_INPUT", "入力内容をご確認ください")

    plans_data = plan_service.generate_plans(db, room)
    selected_plan = next(
        (p for p in plans_data["plans"] if p["plan_id"] == plan_id), None
    )
    room.selected_plan_id = plan_id
    if selected_plan is not None and selected_plan["timeline"] is not None:
        # /recommend で休憩を何回足したかを決定時に引き継ぐ。
        # 未確定の /rests と同じ自動挿入ロジックを再利用し、素の timeline へ重ねる。
        timeline, _ = plan_service.apply_rest_count(
            room, selected_plan["timeline"], count=add_rest_count
        )
        room.selected_timeline = timeline
    else:
        room.selected_timeline = (
            selected_plan["timeline"] if selected_plan is not None else None
        )
    room.phase = PHASE_SELECTED
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(room)

    return SelectionResponse(
        selected_plan_id=room.selected_plan_id,
        phase=room.phase,
        booking=Booking(status="mock", message=BOOKING_MESSAGE),
    )


def confirm_room(db: Session, room_id: str, user_id: str) -> ConfirmResponse:
    """Close member collection and move the room to `confirmed`.

    Only the organizer may confirm. Checks follow the devspec order:
    auth(401) → room(404) → membership(404) → organizer(403) →
    already-confirmed(409) → no-answers(422). Non-members are treated as 404.
    Membership identity is never exposed (no user names / no `members[]`).
    """
    room = db.scalar(select(Room).where(Room.room_id == room_id))
    if room is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")

    membership = db.scalar(
        select(Member).where(Member.room_id == room_id, Member.user_id == user_id)
    )
    if membership is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")
    if not membership.is_organizer:
        raise AppError(403, "NOT_ORGANIZER", "この操作は幹事の方のみ行えます")

    if room.phase != PHASE_COLLECTING:
        raise AppError(409, "ALREADY_CONFIRMED", "すでにメンバーが確定されています")

    if room.area is None:
        raise AppError(422, "AREA_NOT_SET", "行き先を決めてください")

    answered_count = _count_answered(db, room_id)
    if answered_count == 0:
        raise AppError(422, "NOT_ENOUGH_ANSWERS", "まだ回答がありません")

    member_count = db.scalar(
        select(func.count()).select_from(Member).where(Member.room_id == room_id)
    )

    room.phase = PHASE_CONFIRMED
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(room)

    return ConfirmResponse(
        phase=PHASE_CONFIRMED,
        member_count=member_count,
        answered_count=answered_count,
        unanswered_count=member_count - answered_count,
    )


def save_purpose(
    db: Session, room_id: str, user_id: str, data: PurposePayload
) -> PurposeResponse:
    """Save the room's shared purpose (places / activities / foods).

    Only the organizer may edit, and only while the room is `collecting` or
    `confirmed` (before a plan is selected). Non-members are treated as 404
    (so the room's existence is not leaked), and non-organizers get 403.
    Once a plan is selected the purpose is locked (409).
    """
    room = db.scalar(select(Room).where(Room.room_id == room_id))
    if room is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")

    membership = db.scalar(
        select(Member).where(Member.room_id == room_id, Member.user_id == user_id)
    )
    if membership is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")
    if not membership.is_organizer:
        raise AppError(403, "NOT_ORGANIZER", "この操作は幹事の方のみ行えます")

    if room.phase not in PURPOSE_EDITABLE_PHASES:
        raise AppError(409, "ALREADY_CONFIRMED", "すでにメンバーが確定されています")

    room.purpose_places = json.dumps(data.places, ensure_ascii=False)
    room.purpose_activities = json.dumps(data.activities, ensure_ascii=False)
    room.purpose_foods = json.dumps(data.foods, ensure_ascii=False)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(room)

    return PurposeResponse(
        places=data.places,
        activities=data.activities,
        foods=data.foods,
    )


def save_area(
    db: Session, room_id: str, user_id: str, data: AreaPayload
) -> AreaResponse:
    """Save the room's destination (area code).

    Only the organizer may edit, and only while the room is `collecting` or
    `confirmed` (before a plan is selected). Non-members are treated as 404
    (so the room's existence is not leaked), and non-organizers get 403.
    Once a plan is selected the area is locked (409).
    """
    room = db.scalar(select(Room).where(Room.room_id == room_id))
    if room is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")

    membership = db.scalar(
        select(Member).where(Member.room_id == room_id, Member.user_id == user_id)
    )
    if membership is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")
    if not membership.is_organizer:
        raise AppError(403, "NOT_ORGANIZER", "この操作は幹事の方のみ行えます")

    if room.phase not in PURPOSE_EDITABLE_PHASES:
        raise AppError(409, "ALREADY_CONFIRMED", "すでにメンバーが確定されています")

    room.area = data.area
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(room)

    return AreaResponse(area=room.area, area_name=area_name(room.area) or "")


def save_review(
    db: Session, room_id: str, user_id: str, data: ReviewRequest
) -> ReviewResponse:
    """Record the user's post-trip feedback and update their own profile.

    `a_bit_hard` shortens the user's walk limit, `easy` lengthens it, and
    `just_right` leaves it unchanged. Every review increments `trip_count`.
    The response never echoes the `feeling` or any personal value; it only
    reports whether the profile was updated (anonymous survey principle).
    """
    room = db.scalar(select(Room).where(Room.room_id == room_id))
    if room is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")

    membership = db.scalar(
        select(Member).where(Member.room_id == room_id, Member.user_id == user_id)
    )
    if membership is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")

    user = db.scalar(select(User).where(User.user_id == user_id))

    profile_updated = False
    if data.feeling == "a_bit_hard":
        user.walk_limit_min = min(
            WALK_LIMIT_MAX,
            max(WALK_LIMIT_MIN, round(user.walk_limit_min * HARD_FACTOR)),
        )
        profile_updated = True
    elif data.feeling == "easy":
        user.walk_limit_min = min(
            WALK_LIMIT_MAX,
            max(WALK_LIMIT_MIN, round(user.walk_limit_min * EASY_FACTOR)),
        )
        profile_updated = True

    user.trip_count += 1
    user.profile_updated_at = datetime.now()
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    return ReviewResponse(
        accepted=True,
        message=REVIEW_MESSAGE,
        profile_updated=profile_updated,
    )
