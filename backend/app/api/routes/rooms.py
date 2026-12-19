from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user_id, get_db
from app.core.errors import AppError
from app.core.phases import PLAN_ACCESSIBLE_PHASES
from app.models.room import Room
from app.schemas.plan import PlansResponse, RestInsertRequest, RestInsertResponse
from app.schemas.weather import WeatherResponse
from app.schemas.room import (
    AreaPayload,
    AreaResponse,
    ConfirmResponse,
    ConstraintRequest,
    ConstraintResponse,
    ErrorResponse,
    MembersResponse,
    PurposePayload,
    PurposeResponse,
    ReviewRequest,
    ReviewResponse,
    RoomCreate,
    RoomDetailResponse,
    RoomJoinRequest,
    RoomJoinResponse,
    RoomResponse,
    RoomsListResponse,
    SelectionRequest,
    SelectionResponse,
)
from app.services import plan_service, room_service, weather_service

router = APIRouter()


def _get_room_or_404(db: Session, room_id: str) -> Room:
    room = db.query(Room).filter_by(room_id=room_id).first()
    if room is None:
        raise AppError(
            404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています"
        )
    return room


@router.get("", response_model=RoomsListResponse)
def list_rooms(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> RoomsListResponse:
    """Return the rooms the authenticated user participates in (organizer included)."""
    return room_service.list_user_rooms(db, user_id)


@router.post("", response_model=RoomResponse, status_code=status.HTTP_201_CREATED)
def create_room(
    data: RoomCreate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> RoomResponse:
    room = room_service.create_room(db, user_id, data)
    return RoomResponse(
        room_id=room.room_id,
        invite_token=room.invite_token,
        invite_url=f"/invites/{room.invite_token}",
        invite_code=room.invite_code,
        phase=room.phase,
        expires_at=room.expires_at,
    )


@router.post(
    "/{room_id}/join",
    response_model=RoomJoinResponse,
    responses={
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
    },
)
def join_room(
    room_id: str,
    data: RoomJoinRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> RoomJoinResponse:
    try:
        member = room_service.join_room(db, room_id, data.invite_token, user_id)
    except room_service.RoomNotFoundError:
        raise AppError(
            status.HTTP_404_NOT_FOUND,
            "ROOM_NOT_FOUND",
            "このご招待は期限が過ぎています",
        ) from None
    except room_service.RoomFullError:
        raise AppError(
            status.HTTP_409_CONFLICT,
            "ROOM_FULL",
            "定員に達しています",
        ) from None
    except room_service.RoomClosedError:
        raise AppError(
            status.HTTP_409_CONFLICT,
            "ROOM_CLOSED",
            "すでに参加を締め切っています",
        ) from None

    return RoomJoinResponse(
        joined=True,
        room_id=room_id,
        my_answered=member.constraint is not None,
    )


@router.get("/{room_id}", response_model=RoomDetailResponse)
def get_room(
    room_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> RoomDetailResponse:
    detail = room_service.get_room_detail(db, room_id, user_id)
    if detail is None:
        raise AppError(
            404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています"
        )
    return detail


@router.get("/{room_id}/members", response_model=MembersResponse, responses={404: {"model": ErrorResponse}})
def get_room_members(
    room_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> MembersResponse:
    """参加者の表示名一覧（会員間で共有される参加者表示のための合意済み緩和）。"""
    result = room_service.get_room_members(db, room_id, user_id)
    if result is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")
    return result


@router.get("/{room_id}/plans", response_model=PlansResponse)
def get_plans(
    room_id: str,
    refresh: bool = False,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> PlansResponse:
    room = _get_room_or_404(db, room_id)
    if room.area is None:
        raise AppError(422, "AREA_NOT_SET", "行き先を決めてください")
    if room.phase not in PLAN_ACCESSIBLE_PHASES:
        raise AppError(
            422, "NOT_CONFIRMED", "先にメンバーを確定してください"
        )
    data = plan_service.generate_plans(db, room)
    return PlansResponse(**data)


@router.get("/{room_id}/weather", response_model=WeatherResponse, responses={404: {"model": ErrorResponse}})
def get_weather(
    room_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> WeatherResponse:
    return weather_service.get_weather(db, room_id)


@router.post(
    "/{room_id}/plans/{plan_id}/rests",
    response_model=RestInsertResponse,
    responses={422: {"model": ErrorResponse}, 409: {"model": ErrorResponse}},
)
def insert_rest(
    room_id: str,
    plan_id: str,
    data: RestInsertRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> RestInsertResponse:
    room = _get_room_or_404(db, room_id)
    result = plan_service.insert_rest(
        db,
        room,
        plan_id,
        user_id,
        after_index=data.after_index,
        insert_at=data.insert_at,
        duration_min=data.duration_min,
        count=data.count,
    )
    return RestInsertResponse(**result)


@router.post("/{room_id}/confirm", response_model=ConfirmResponse)
def confirm_room(
    room_id: str,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> ConfirmResponse:
    return room_service.confirm_room(db, room_id, user_id)


@router.put("/{room_id}/purpose", response_model=PurposeResponse)
def save_purpose(
    room_id: str,
    data: PurposePayload,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> PurposeResponse:
    return room_service.save_purpose(db, room_id, user_id, data)


@router.put("/{room_id}/area", response_model=AreaResponse)
def save_area(
    room_id: str,
    data: AreaPayload,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> AreaResponse:
    return room_service.save_area(db, room_id, user_id, data)


@router.put(
    "/{room_id}/members/me/constraint", response_model=ConstraintResponse
)
def save_constraint(
    room_id: str,
    data: ConstraintRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> ConstraintResponse:
    result = room_service.save_constraint(db, room_id, user_id, data)
    if result is None:
        raise AppError(
            404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています"
        )
    return result


@router.post("/{room_id}/selection", response_model=SelectionResponse)
def select_plan(
    room_id: str,
    data: SelectionRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> SelectionResponse:
    return room_service.select_plan(
        db, room_id, user_id, data.plan_id, add_rest_count=data.add_rest_count
    )


@router.post("/{room_id}/reviews", response_model=ReviewResponse)
def post_review(
    room_id: str,
    data: ReviewRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> ReviewResponse:
    return room_service.save_review(db, room_id, user_id, data)
