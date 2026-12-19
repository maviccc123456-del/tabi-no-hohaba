from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.areas import area_name
from app.core.errors import AppError
from app.schemas.room import ErrorResponse, InviteResponse, InviteResolveResponse
from app.services import room_service

router = APIRouter()


@router.get(
    "/by-code/{invite_code}",
    response_model=InviteResolveResponse,
    responses={404: {"model": ErrorResponse}},
)
def get_invite_by_code(
    invite_code: str,
    db: Session = Depends(get_db),
) -> InviteResolveResponse:
    try:
        invite_token = room_service.get_invite_token_by_code(db, invite_code)
    except room_service.RoomNotFoundError:
        raise AppError(
            404,
            "ROOM_NOT_FOUND",
            "この番号で旅が見つかりませんでした",
        ) from None

    return InviteResolveResponse(invite_token=invite_token)


@router.get(
    "/{invite_token}",
    response_model=InviteResponse,
    responses={404: {"model": ErrorResponse}},
)
def get_invite(
    invite_token: str,
    db: Session = Depends(get_db),
) -> InviteResponse:
    try:
        room = room_service.get_room_by_invite_token(db, invite_token)
    except room_service.RoomNotFoundError:
        raise AppError(
            404,
            "ROOM_NOT_FOUND",
            "このご招待は期限が過ぎています",
        ) from None

    return InviteResponse(
        room_id=room.room_id,
        date=room.date,
        area_name=area_name(room.area),
        organizer_display_name=room_service.get_organizer_display_name(
            db, room.room_id
        ),
        headcount=room.headcount,
        valid=room_service.is_invite_valid(room),
        requires_login=False,
    )
