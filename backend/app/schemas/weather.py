from datetime import date
from typing import Literal

from pydantic import BaseModel


RiskLevel = Literal["safe", "caution", "warning", "danger"]


class WeatherHourly(BaseModel):
    hour: int
    temp_c: float
    humidity: int
    wbgt: float
    level: RiskLevel


class WeatherResponse(BaseModel):
    date: date
    hourly: list[WeatherHourly]
    disclaimer: str