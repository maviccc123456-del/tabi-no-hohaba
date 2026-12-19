from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

EventType = Literal[
    "rest_suggestion",
    "pace_gap",
    "heat_warning",
    "weather_change",
]


class LiveAction(BaseModel):
    label: str
    spot_id: str | None = None
    endpoint: str | None = None


class LiveEventResponse(BaseModel):
    event_id: str
    type: EventType
    created_at: datetime
    message: str
    action: LiveAction | None = None


class LiveState(BaseModel):
    cumulative_steps: int = Field(ge=0)
    since_last_rest_min: int = Field(ge=0)


class LiveResponse(BaseModel):
    server_time: datetime
    events: list[LiveEventResponse]
    next_since: str
    state: LiveState
