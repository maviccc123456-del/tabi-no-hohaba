from datetime import date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.room import Room
from app.services.weather_service import classify_wbgt


def _insert_room(
    db_session: Session,
    room_id: str,
    *,
    area: str,
    room_date: date = date(2026, 9, 20),
) -> None:
    """Insert a Room directly so `area`/`date` can be any value."""
    db_session.add(
        Room(
            room_id=room_id,
            invite_token=f"tok_{room_id}",
            invite_code=f"code_{room_id}",
            title=None,
            date=room_date,
            headcount=4,
            budget_per_person=20000,
            area=area,
            activity="onsen",
            nights=0,
            phase="collecting",
            selected_plan_id=None,
            purpose_places=None,
            purpose_activities=None,
            purpose_foods=None,
            virtual_clock=0,
            expires_at=datetime.now() + timedelta(days=7),
            created_at=datetime.now(),
        )
    )
    db_session.commit()


def _make_weather_room(db_session: Session, room_id: str, *, area: str) -> None:
    _insert_room(db_session, room_id, area=area)


def test_t01_hakone_returns_weather(
    client: TestClient, db_session: Session, logged_in
) -> None:
    _make_weather_room(db_session, "r_weather01", area="hakone")

    res = client.get("/api/rooms/r_weather01/weather")

    assert res.status_code == 200
    body = res.json()
    assert "disclaimer" in body
    assert isinstance(body["hourly"], list) and body["hourly"]


def test_t02_hourly_has_all_expected_keys(
    client: TestClient, db_session: Session, logged_in
) -> None:
    _make_weather_room(db_session, "r_weather02", area="hakone")

    res = client.get("/api/rooms/r_weather02/weather")

    assert res.status_code == 200
    first = res.json()["hourly"][0]
    assert {"hour", "temp_c", "humidity", "wbgt", "level"} <= set(first.keys())


def test_t03_level_matches_wbgt_thresholds(
    client: TestClient, db_session: Session, logged_in
) -> None:
    _make_weather_room(db_session, "r_weather03", area="hakone")

    res = client.get("/api/rooms/r_weather03/weather")

    assert res.status_code == 200
    for h in res.json()["hourly"]:
        wbgt = h["wbgt"]
        if wbgt < 24:
            assert h["level"] == "safe"
        elif wbgt < 28:
            assert h["level"] == "caution"
        elif wbgt < 31:
            assert h["level"] == "warning"
        else:
            assert h["level"] == "danger"


def test_t04_disclaimer_matches_source(
    client: TestClient, db_session: Session, logged_in
) -> None:
    _make_weather_room(db_session, "r_weather04", area="hakone")

    res = client.get("/api/rooms/r_weather04/weather")

    assert res.status_code == 200
    assert (
        res.json()["disclaimer"]
        == "暑さ指数（環境情報）です。健康状態の診断は行いません。"
    )


def test_t05_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/rooms/r_weather05/weather")

    assert res.status_code == 401
    assert res.json()["code"] == "NOT_AUTHENTICATED"


def test_t06_nonexistent_room_returns_404(
    client: TestClient, logged_in
) -> None:
    res = client.get("/api/rooms/r_badroom000/weather")

    assert res.status_code == 404
    assert res.json()["code"] == "ROOM_NOT_FOUND"


def test_t07_unknown_area_returns_404(
    client: TestClient, db_session: Session, logged_in
) -> None:
    _make_weather_room(db_session, "r_weather07", area="okinawa")

    res = client.get("/api/rooms/r_weather07/weather")

    assert res.status_code == 404
    assert res.json()["code"] == "WEATHER_NOT_FOUND"


def test_t08_boundary_wbgt_24_is_caution() -> None:
    assert classify_wbgt(24.0) == "caution"


def test_t09_boundary_wbgt_28_is_warning() -> None:
    assert classify_wbgt(28.0) == "warning"


def test_t10_no_members_key(
    client: TestClient, db_session: Session, logged_in
) -> None:
    _make_weather_room(db_session, "r_weather10", area="hakone")

    res = client.get("/api/rooms/r_weather10/weather")

    assert res.status_code == 200
    assert "members" not in res.json()