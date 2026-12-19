from typing import Any, Literal

from pydantic import BaseModel, Field


class Relaxation(BaseModel):
    applied: bool
    steps: list[str] = []
    message: str | None = None


class Excluded(BaseModel):
    hotels: int
    spots: int
    reason_top: str


class Breakdown(BaseModel):
    steps: int
    move_min: int
    rests: int
    cost: int
    stairs_count: int


class Hotel(BaseModel):
    hotel_id: str
    name: str
    badges: list[str] = []
    badge_source: dict[str, Any] = {}
    bath_distance_m: int | None = None
    price: int
    image_url: str


class TimelineItem(BaseModel):
    index: int
    day: int = 1
    type: Literal["move", "spot", "rest", "hotel"]
    name: str
    start_at: str
    duration_min: int
    steps: int | None = None
    stairs: bool | None = None
    toilet: bool | None = None
    indoor: bool | None = None
    cost: int | None = None
    source: str | None = None
    bookable: bool | None = None
    removable: bool | None = None


class Plan(BaseModel):
    plan_id: str
    label: Literal["easy", "standard", "full"]
    label_ja: str
    burden_score: int
    breakdown: Breakdown
    why: str
    hotel: Hotel | None = None
    timeline: list[TimelineItem] = []
    heat_risk: list[Any] = []


class PlansResponse(BaseModel):
    generated_at: str
    group_summary: dict
    relaxation: Relaxation
    excluded: Excluded
    plans: list[Plan]


class RestInsertRequest(BaseModel):
    # after_index（指定 index の直後に挿入）と insert_at（HH:MM の時刻で挿入。
    # 行程の途中なら行程を2分割して間に休憩を挟む）のどちらかを指定する。
    # 未確定プランでは位置を指定せず count（最初の検索結果に何回挿入するか）だけを
    # 送る。count と位置指定の同時送信は 400（plan_service 側で判定）。
    after_index: int | None = Field(default=None, ge=0)
    insert_at: str | None = None
    duration_min: int = 30
    count: int = Field(default=1, ge=1)


class RestInsertResponse(BaseModel):
    plan_id: str
    burden_score: int
    breakdown: Breakdown
    inserted: TimelineItem
    timeline: list[TimelineItem]