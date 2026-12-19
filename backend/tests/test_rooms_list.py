import re
from datetime import date, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.room import Room


def valid_payload(days: int = 2) -> dict:
    """Build a valid room-create body with date `days` away from today."""
    return {
        "date": (date.today() + timedelta(days=days)).isoformat(),
        "headcount": 4,
        "budget_per_person": 20000,
        "area": "hakone",
    }


def _create_room(client: TestClient) -> dict:
    """Create a room via POST /api/rooms and return its response body."""
    res = client.post("/api/rooms", json=valid_payload())
    assert res.status_code == 201
    return res.json()


def _add_member(
    db_session: Session, room_id: str, user_id: str, joined_at: datetime
) -> None:
    """Insert a non-organizer member directly with a controlled joined_at."""
    db_session.add(
        Member(
            user_id=user_id,
            room_id=room_id,
            is_organizer=False,
            joined_at=joined_at,
        )
    )
    db_session.commit()


def test_t01_requires_auth_and_returns_own_single_room(
    client: TestClient, login_as
) -> None:
    login_as("u_tanaka")
    created = _create_room(client)

    login_as("u_tanaka")
    res = client.get("/api/rooms")

    assert res.status_code == 200
    body = res.json()
    assert len(body["rooms"]) == 1
    item = body["rooms"][0]
    assert set(item.keys()) == {
        "room_id",
        "title",
        "date",
        "area_name",
        "headcount",
        "joined_count",
        "phase",
    }
    assert item["room_id"] == created["room_id"]
    assert item["joined_count"] == 1
    assert item["phase"] == "collecting"


def test_t02_returns_all_rooms_user_member_of(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_a = _create_room(client)["room_id"]

    login_as("u_suzuki")
    room_b = _create_room(client)["room_id"]
    join_res = client.post(
        f"/api/rooms/{room_a}/join",
        json={"invite_token": _token(db_session, room_a)},
    )
    assert join_res.status_code == 200

    res = client.get("/api/rooms")

    assert res.status_code == 200
    room_ids = {r["room_id"] for r in res.json()["rooms"]}
    assert room_a in room_ids
    assert room_b in room_ids


def _token(db_session: Session, room_id: str) -> str:
    return db_session.query(Room).filter_by(room_id=room_id).one().invite_token


def test_t03_excludes_rooms_user_not_in(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_a = _create_room(client)["room_id"]

    login_as("u_suzuki")
    room_b = _create_room(client)["room_id"]
    client.post(
        f"/api/rooms/{room_a}/join",
        json={"invite_token": _token(db_session, room_a)},
    )

    login_as("u_tanaka")
    res = client.get("/api/rooms")

    assert res.status_code == 200
    room_ids = {r["room_id"] for r in res.json()["rooms"]}
    assert room_ids == {room_a}
    assert room_b not in room_ids


def test_t04_empty_list_when_in_no_room(client: TestClient, login_as) -> None:
    login_as("u_sato")
    res = client.get("/api/rooms")

    assert res.status_code == 200
    assert res.json()["rooms"] == []


def test_t05_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/rooms")

    assert res.status_code == 401
    body = res.json()
    assert body["code"] == "NOT_AUTHENTICATED"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t06_returns_joined_count_and_formatted_date(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    created = _create_room(client)
    now = datetime.now()
    _add_member(db_session, created["room_id"], "u_suzuki", now)
    _add_member(db_session, created["room_id"], "u_sato", now)

    login_as("u_tanaka")
    res = client.get("/api/rooms")

    assert res.status_code == 200
    item = res.json()["rooms"][0]
    assert item["joined_count"] == 3
    assert item["headcount"] == 4
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", item["date"])


def test_t07_title_falls_back_to_area_name(
    client: TestClient, login_as
) -> None:
    login_as("u_tanaka")
    _create_room(client)

    res = client.get("/api/rooms")

    assert res.status_code == 200
    item = res.json()["rooms"][0]
    assert item["area_name"] == "箱根"
    assert item["title"] == "箱根の旅"


def test_t08_rooms_ordered_by_user_joined_at(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_a = _create_room(client)["room_id"]

    login_as("u_suzuki")
    room_b = _create_room(client)["room_id"]

    base = datetime(2026, 1, 1, 10, 0, 0)
    _add_member(db_session, room_a, "u_suzuki", base)

    login_as("u_suzuki")
    res = client.get("/api/rooms")

    assert res.status_code == 200
    room_ids = [r["room_id"] for r in res.json()["rooms"]]
    assert room_ids == [room_a, room_b]


def test_t09_returns_all_phases_with_preserved_values(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_a = _create_room(client)["room_id"]
    room_b = _create_room(client)["room_id"]
    room_b_row = db_session.query(Room).filter_by(room_id=room_b).one()
    room_b_row.phase = "confirmed"
    db_session.commit()

    res = client.get("/api/rooms")

    assert res.status_code == 200
    by_id = {r["room_id"]: r for r in res.json()["rooms"]}
    assert room_a in by_id
    assert room_b in by_id
    assert by_id[room_a]["phase"] == "collecting"
    assert by_id[room_b]["phase"] == "confirmed"


def test_t10_anonymity_no_personal_keys_per_item(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_a = _create_room(client)["room_id"]
    room_b = _create_room(client)["room_id"]
    now = datetime.now()
    _add_member(db_session, room_a, "u_suzuki", now)
    _add_member(db_session, room_b, "u_suzuki", now)

    login_as("u_suzuki")
    res = client.get("/api/rooms")

    assert res.status_code == 200
    for item in res.json()["rooms"]:
        assert "members" not in item
        assert "constraint" not in item
        assert "user_id" not in item
        assert "joined_at" not in item