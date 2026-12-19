from datetime import datetime

from pydantic import BaseModel


class StepsRequest(BaseModel):
    room_id: str
    member_index: int | None = None
    add_steps: int


class StepsResponse(BaseModel):
    cumulative_steps: list[int]
    triggered_events: list[str] = []


class ClockRequest(BaseModel):
    room_id: str
    advance_min: int


class ClockResponse(BaseModel):
    server_time: datetime
    triggered_events: list[str] = []


class ResetResponse(BaseModel):
    reset: bool = True


class RestRequest(BaseModel):
    room_id: str


class RestResponse(BaseModel):
    event_type: str = "rest_suggestion"
    message: str
    action: dict | None = None
    triggered: bool = True