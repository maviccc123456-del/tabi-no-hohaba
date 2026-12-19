import json
import os

from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models.room import Room
from app.schemas.weather import RiskLevel, WeatherHourly, WeatherResponse


def _load_weather_json() -> list[dict]:
    path = os.path.join(os.path.dirname(__file__), "..", "..", "data", "weather.json")
    with open(path, encoding="utf-8") as f:
        return json.load(f)


_CLASSIFY = [
    (24.0, "safe"),
    (28.0, "caution"),
    (31.0, "warning"),
]


def classify_wbgt(wbgt: float) -> RiskLevel:
    """Map a WBGT value to a RiskLevel using ascending thresholds."""
    for threshold, level in _CLASSIFY:
        if wbgt < threshold:
            return level  # type: ignore[return-value]
    return "danger"


def get_weather(db: Session, room_id: str) -> WeatherResponse:
    room = db.query(Room).filter_by(room_id=room_id).first()
    if room is None:
        raise AppError(404, "ROOM_NOT_FOUND", "このご招待は期限が過ぎています")

    if room.area is None:
        return WeatherResponse(date=room.date, hourly=[], disclaimer="")

    rows = _load_weather_json()
    target_date = room.date.isoformat()
    row = next(
        (
            r
            for r in rows
            if r.get("area") == room.area and r.get("date") == target_date
        ),
        None,
    )
    if row is None:
        raise AppError(
            404, "WEATHER_NOT_FOUND", "このエリアの気象情報はまだ用意されていません"
        )

    hourly = [
        WeatherHourly(
            hour=h["hour"],
            temp_c=h["temp_c"],
            humidity=h["humidity"],
            wbgt=h["wbgt"],
            level=classify_wbgt(h["wbgt"]),
        )
        for h in row["hourly"]
    ]
    return WeatherResponse(date=room.date, hourly=hourly, disclaimer=row["disclaimer"])