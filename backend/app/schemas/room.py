from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.areas import AREA_CODES


class RoomCreate(BaseModel):
    date: date
    headcount: int = Field(ge=2, le=8)
    budget_per_person: int = Field(ge=5000, le=100000)
    area: str | None = None
    activity: Literal["onsen", "golf", "sightseeing"] = "onsen"
    nights: int = Field(default=0, ge=0)
    title: str | None = None

    @field_validator("date")
    @classmethod
    def date_must_be_today_or_later(cls, value: date) -> date:
        if value < date.today():
            raise ValueError("日程を確認してください（過去の日付は指定できません）")
        return value

    @field_validator("area")
    @classmethod
    def area_must_be_code(cls, value: str | None) -> str | None:
        if value is None:
            return value
        if value not in AREA_CODES:
            raise ValueError("入力内容を確認してください")
        return value


class AreaPayload(BaseModel):
    area: str

    @field_validator("area")
    @classmethod
    def area_must_be_code(cls, value: str) -> str:
        if value not in AREA_CODES:
            raise ValueError("入力内容を確認してください")
        return value


class AreaResponse(BaseModel):
    area: str
    area_name: str


class RoomResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    room_id: str
    invite_token: str
    invite_url: str
    invite_code: str
    phase: str
    expires_at: datetime


class InviteResolveResponse(BaseModel):
    invite_token: str


class InviteResponse(BaseModel):
    room_id: str
    date: date
    area_name: str | None
    organizer_display_name: str
    headcount: int
    valid: bool
    requires_login: bool


class RoomJoinRequest(BaseModel):
    invite_token: str = Field(min_length=1)


class RoomJoinResponse(BaseModel):
    joined: bool
    room_id: str
    my_answered: bool


class ErrorResponse(BaseModel):
    code: str
    message: str
    detail: str | None = None


class PurposePayload(BaseModel):
    places: list[str] = []
    activities: list[str] = []
    foods: list[str] = []


class RoomDetailResponse(BaseModel):
    room_id: str
    title: str
    date: date
    area_name: str | None
    area: str | None
    headcount: int
    joined_count: int
    answered_count: int
    is_organizer: bool
    my_answered: bool
    plans_ready: bool
    selected_plan_id: str | None
    selected_timeline: list[dict] | None = None
    phase: str
    purpose: PurposePayload
    invite_code: str | None = None
    invite_url: str | None = None


BodyPart = Literal["knee", "lower_back", "hip", "foot", "shoulder", "eye", "ear", "heart"]
ConstraintSource = Literal["tap", "steps", "both", "learned"]


class ConstraintAnswer(BaseModel):
    """docs/api.md の Constraint。部分指定可（既定値で補完）。"""

    walk_limit_min: int = Field(default=30, ge=5, le=120)
    stairs_ok: bool = True
    toilet_frequent: bool = False
    hearing_support: bool = False
    break_every_min: int = Field(default=90, ge=30, le=180)
    tapped_parts: list[BodyPart] = []


class ConstraintRequest(BaseModel):
    use_my_profile: bool = False
    source: ConstraintSource = "tap"
    tapped_parts: list[BodyPart] = []
    answers: ConstraintAnswer | None = None
    save_to_profile: bool = True


class ConstraintResponse(BaseModel):
    accepted: bool
    answered_count: int
    message: str


class SelectionRequest(BaseModel):
    plan_id: str
    add_rest_count: int = Field(default=0, ge=0, le=20)


class ConfirmResponse(BaseModel):
    phase: Literal["confirmed"]
    member_count: int
    answered_count: int
    unanswered_count: int


class Booking(BaseModel):
    status: Literal["mock"]
    message: str


class SelectionResponse(BaseModel):
    selected_plan_id: str
    phase: Literal["selected"]
    booking: Booking


class PurposeResponse(PurposePayload):
    pass  # 保存値をエコーバック


class ReviewRequest(BaseModel):
    feeling: Literal["just_right", "a_bit_hard", "easy"]


class ReviewResponse(BaseModel):
    accepted: bool
    message: str
    profile_updated: bool


class MemberItem(BaseModel):
    """参加者の表示名のみ。回答・制約属性は一切含めない。"""

    display_name: str


class MembersResponse(BaseModel):
    """ルーム参加者の表示名一覧。joined_at 昇順。"""

    members: list[MemberItem]


class RoomSummaryItem(BaseModel):
    """一覧に表示するルームの概要。joined_count（件数）のみで、名簿・制約は含めない。"""

    room_id: str
    title: str
    date: date
    area_name: str | None
    headcount: int
    joined_count: int
    phase: str


class RoomsListResponse(BaseModel):
    rooms: list[RoomSummaryItem]
