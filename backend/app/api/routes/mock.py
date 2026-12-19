from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.schemas.mock import (
    ClockRequest,
    ClockResponse,
    ResetResponse,
    RestRequest,
    RestResponse,
    StepsRequest,
    StepsResponse,
)
from app.services import mock_service

router = APIRouter()


@router.post("/steps", response_model=StepsResponse)
def post_steps(
    data: StepsRequest,
    db: Session = Depends(get_db),
) -> StepsResponse:
    cumulative_steps = mock_service.add_steps(
        db, data.room_id, data.member_index, data.add_steps
    )
    return StepsResponse(cumulative_steps=cumulative_steps)


@router.post("/clock", response_model=ClockResponse)
def post_clock(
    data: ClockRequest,
    db: Session = Depends(get_db),
) -> ClockResponse:
    server_time = mock_service.advance_clock(db, data.room_id, data.advance_min)
    return ClockResponse(server_time=server_time)


@router.post("/reset", response_model=ResetResponse)
def post_reset(
    db: Session = Depends(get_db),
) -> ResetResponse:
    mock_service.reset_all(db)
    return ResetResponse()


@router.post("/rest", response_model=RestResponse)
def post_rest(
    data: RestRequest,
    db: Session = Depends(get_db),
) -> RestResponse:
    action = mock_service.trigger_rest(db, data.room_id)
    return RestResponse(message="そろそろ休憩しませんか", action=action)