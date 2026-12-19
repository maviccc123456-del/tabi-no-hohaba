from datetime import date, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.user import User
from app.services import room_service


def _valid_payload(days: int = 1) -> dict:
    return {
        "date": (date.today() + timedelta(days=days)).isoformat(),
        "headcount": 4,
        "budget_per_person": 20000,
        "area": "hakone",
    }


def _create_room(client: TestClient) -> str:
    res = client.post("/api/rooms", json=_valid_payload())
    assert res.status_code == 201
    return res.json()["room_id"]


def _add_member(db: Session, room_id: str, user_id: str, organizer: bool = False) -> None:
    db.add(
        Member(
            user_id=user_id,
            room_id=room_id,
            is_organizer=organizer,
            joined_at=datetime.now(),
        )
    )
    db.commit()


def _add_user(db: Session, user_id: str) -> User:
    user = User(user_id=user_id, display_name=f"Demo {user_id}")
    db.add(user)
    db.commit()
    return user


def test_t01_partial_answers_filled_with_defaults(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room(client)

    res = client.put(
        f"/api/rooms/{room_id}/members/me/constraint",
        json={"answers": {"walk_limit_min": 15, "stairs_ok": False}},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["accepted"] is True
    assert body["answered_count"] == 1
    assert body["message"]

    member = db_session.query(Member).filter_by(user_id="u_demo1").one()
    assert member.constraint == {
        "walk_limit_min": 15,
        "stairs_ok": False,
        "toilet_frequent": False,
        "hearing_support": False,
        "break_every_min": 90,
        "tapped_parts": [],
    }


def test_t02_answered_count_increases(client: TestClient, db_session: Session, login_as) -> None:
    login_as("u_demo1")
    room_id = _create_room(client)
    _add_member(db_session, room_id, "u_demo2", organizer=False)

    login_as("u_demo1")
    res1 = client.put(
        f"/api/rooms/{room_id}/members/me/constraint",
        json={"answers": {"walk_limit_min": 15}},
    )
    assert res1.status_code == 200
    assert res1.json()["answered_count"] == 1

    login_as("u_demo2")
    res2 = client.put(
        f"/api/rooms/{room_id}/members/me/constraint",
        json={"answers": {"walk_limit_min": 40}},
    )
    assert res2.status_code == 200
    assert res2.json()["answered_count"] == 2


def test_t03_fold_group_constraint_completes_unanswered(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_demo1")
    room_id = _create_room(client)
    _add_member(db_session, room_id, "u_demo2", organizer=False)
    _add_member(db_session, room_id, "u_demo3", organizer=False)

    u1 = db_session.query(Member).filter_by(user_id="u_demo1").one()
    u1.constraint = {
        "walk_limit_min": 15,
        "stairs_ok": False,
        "toilet_frequent": False,
        "hearing_support": False,
        "break_every_min": 60,
        "tapped_parts": [],
    }
    u2 = db_session.query(Member).filter_by(user_id="u_demo2").one()
    u2.constraint = {
        "walk_limit_min": 40,
        "stairs_ok": True,
        "toilet_frequent": True,
        "hearing_support": False,
        "break_every_min": 90,
        "tapped_parts": [],
    }
    db_session.commit()

    members = db_session.query(Member).filter_by(room_id=room_id).all()
    result = room_service.fold_group_constraint(members)

    assert result["max_walk_min"] == 15
    assert result["stairs_ok"] is False
    assert result["toilet_priority"] is True
    assert result["break_every_min"] == 60
    assert result["based_on"] == "参加者3名の回答"


def test_t04_use_my_profile_reads_without_overwrite(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_demo1")
    room_id = _create_room(client)
    user = _add_user(db_session, "u_demo1")
    user.walk_limit_min = 25
    user.stairs_ok = False
    user.tapped_parts = ["knee"]
    db_session.commit()

    res = client.put(
        f"/api/rooms/{room_id}/members/me/constraint",
        json={"use_my_profile": True},
    )

    assert res.status_code == 200
    assert res.json()["accepted"] is True

    member = db_session.query(Member).filter_by(user_id="u_demo1").one()
    assert member.constraint["walk_limit_min"] == 25
    assert member.constraint["stairs_ok"] is False
    assert member.constraint["tapped_parts"] == ["knee"]

    db_session.refresh(user)
    assert user.walk_limit_min == 25
    assert user.profile_updated_at is None


def test_t05_save_to_profile_persists(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room(client)
    _add_user(db_session, "u_demo1")

    res = client.put(
        f"/api/rooms/{room_id}/members/me/constraint",
        json={
            "answers": {"walk_limit_min": 12, "stairs_ok": False},
            "save_to_profile": True,
            "source": "tap",
        },
    )

    assert res.status_code == 200

    user = db_session.query(User).filter_by(user_id="u_demo1").one()
    assert user.walk_limit_min == 12
    assert user.stairs_ok is False
    assert user.source == "tap"
    assert user.profile_updated_at is not None


def test_t06_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.put("/api/rooms/r_dummy000000/members/me/constraint", json={})

    assert res.status_code == 401
    assert res.json()["code"]


def test_t07_non_member_returns_404(client: TestClient, login_as) -> None:
    login_as("u_demo1")
    room_id = _create_room(client)

    login_as("u_notmember")
    res = client.put(
        f"/api/rooms/{room_id}/members/me/constraint",
        json={"answers": {"walk_limit_min": 30}},
    )

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "ROOM_NOT_FOUND"
    assert body["message"]


def test_t08_response_has_no_personal_keys(client: TestClient, logged_in) -> None:
    room_id = _create_room(client)

    res = client.put(
        f"/api/rooms/{room_id}/members/me/constraint",
        json={
            "answers": {"walk_limit_min": 15, "tapped_parts": ["knee", "hip"]},
        },
    )

    assert res.status_code == 200
    body = res.json()
    assert set(body.keys()) == {"accepted", "answered_count", "message"}
    for key in ("constraint", "tapped_parts", "answers", "walk_limit_min", "source"):
        assert key not in body


def test_t09_fold_two_members_returns_based_on_only(client: TestClient, db_session: Session, login_as) -> None:
    login_as("u_demo1")
    room_id = _create_room(client)
    _add_member(db_session, room_id, "u_demo2", organizer=False)

    u1 = db_session.query(Member).filter_by(user_id="u_demo1").one()
    u1.constraint = {
        "walk_limit_min": 15,
        "stairs_ok": False,
        "toilet_frequent": False,
        "hearing_support": False,
        "break_every_min": 60,
        "tapped_parts": [],
    }
    u2 = db_session.query(Member).filter_by(user_id="u_demo2").one()
    u2.constraint = {
        "walk_limit_min": 15,
        "stairs_ok": False,
        "toilet_frequent": False,
        "hearing_support": False,
        "break_every_min": 60,
        "tapped_parts": [],
    }
    db_session.commit()

    members = db_session.query(Member).filter_by(room_id=room_id).all()
    result = room_service.fold_group_constraint(members)

    assert set(result.keys()) == {"based_on"}
    assert result["based_on"] == "参加者2名の回答"


def test_t10_out_of_range_returns_422(client: TestClient, db_session: Session, logged_in) -> None:
    room_id = _create_room(client)

    res = client.put(
        f"/api/rooms/{room_id}/members/me/constraint",
        json={"answers": {"break_every_min": 200}},
    )

    assert res.status_code == 422

    member = db_session.query(Member).filter_by(user_id="u_demo1").one()
    assert member.constraint is None


def test_t11_get_room_reflects_real_answer_count(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_demo1")
    room_id = _create_room(client)
    _add_member(db_session, room_id, "u_demo2", organizer=False)

    res = client.put(
        f"/api/rooms/{room_id}/members/me/constraint",
        json={"answers": {"walk_limit_min": 15}},
    )
    assert res.status_code == 200

    res = client.get(f"/api/rooms/{room_id}")

    assert res.status_code == 200
    body = res.json()
    assert body["answered_count"] == 1
    assert body["my_answered"] is True