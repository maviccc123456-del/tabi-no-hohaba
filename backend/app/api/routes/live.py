from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user_id, get_db
from app.schemas.live import LiveEventResponse, LiveResponse, LiveState
from app.services import live_service

router = APIRouter()


@router.get("/{room_id}/live", response_model=LiveResponse)
def get_live(
    room_id: str,
    since: str | None = Query(default=None),
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> LiveResponse:
    server_time, events, next_since, steps, since_last_rest = (
        live_service.get_live(db, room_id, user_id, since)
    )
    return LiveResponse(
        server_time=server_time,
        events=[
            LiveEventResponse(
                event_id=f"ev_{event.id}",
                type=event.type,
                created_at=event.created_at,
                message=event.message,
                action=event.action,
            )
            for event in events
        ],
        next_since=next_since,
        state=LiveState(
            cumulative_steps=steps,
            since_last_rest_min=since_last_rest,
        ),
    )
