from datetime import date as Date
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.plan import Hotel

Area = Literal["hakone", "kawagoe", "atami"]


class HotelSearchResponse(BaseModel):
    area: Area
    date: Date
    hotels: list[Hotel] = Field(default_factory=list)
