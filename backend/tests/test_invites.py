from datetime import date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.room import Room


def valid_payload(days: int = 1) -> dict:
    return {
        "date": (date.today() + timedelta(days=days)).isoformat(),
        "headcount": 4,
        "budget_per_person": 20000,
        "area": "hakone",
    }


def create_room(client: TestClient) -> dict:
    res = client.post("/api/rooms", json=valid_payload())
    assert res.status_code == 201
    return res.json()


def test_t01_by_code_resolves_to_room_token(
    client: TestClient, db_session: Session, logged_in
) -> None:
    created = create_room(client)
    code = db_session.query(Room).filter_by(room_id=created["room_id"]).one().invite_code

    res = client.get(f"/api/invites/by-code/{code}")

    assert res.status_code == 200
    assert res.json()["invite_token"] == created["invite_token"]


def test_t02_created_code_resolves_to_same_token(
    client: TestClient, db_session: Session, logged_in
) -> None:
    created = create_room(client)
    saved = db_session.query(Room).filter_by(room_id=created["room_id"]).one()

    res = client.get(f"/api/invites/by-code/{saved.invite_code}")

    assert res.status_code == 200
    assert res.json()["invite_token"] == saved.invite_token


def test_t03_unknown_code_returns_404(client: TestClient, logged_in) -> None:
    res = client.get("/api/invites/by-code/999999")

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "ROOM_NOT_FOUND"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t05_create_room_returns_six_digit_code(
    client: TestClient, logged_in
) -> None:
    res = client.post("/api/rooms", json=valid_payload())

    assert res.status_code == 201
    code = res.json()["invite_code"]
    import re

    assert re.fullmatch(r"\d{6}", code) is not None


def test_t07_expired_room_code_still_resolves(
    client: TestClient, db_session: Session, logged_in
) -> None:
    created = create_room(client)
    room = db_session.query(Room).filter_by(room_id=created["room_id"]).one()
    room.expires_at = datetime.now() - timedelta(days=1)
    db_session.commit()

    res = client.get(f"/api/invites/by-code/{room.invite_code}")

    assert res.status_code == 200
    assert res.json()["invite_token"] == room.invite_token


def test_a01_resolution_response_has_no_member_data(
    client: TestClient, db_session: Session, logged_in
) -> None:
    created = create_room(client)
    code = db_session.query(Room).filter_by(room_id=created["room_id"]).one().invite_code

    res = client.get(f"/api/invites/by-code/{code}")

    assert res.status_code == 200
    body = res.json()
    assert set(body.keys()) == {"invite_token"}
    assert "members" not in body
    assert "constraint" not in body