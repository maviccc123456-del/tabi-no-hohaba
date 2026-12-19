from datetime import date, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.user import User

REVIEW_MESSAGE = "次回はもう少し短めにご提案します"


def make_room(
    client: TestClient,
    db_session: Session,
    *,
    member: str = "u_tanaka",
) -> str:
    """Create a room whose only member is `member` (also the organizer)."""
    res = client.post(
        "/api/rooms",
        json={
            "date": (date.today() + timedelta(days=2)).isoformat(),
            "headcount": 2,
            "budget_per_person": 20000,
            "area": "hakone",
        },
    )
    assert res.status_code == 201
    room_id = res.json()["room_id"]

    org = db_session.query(Member).filter_by(room_id=room_id, is_organizer=True).one()
    org.user_id = member
    db_session.commit()
    return room_id


def _get_user(db_session: Session, user_id: str = "u_tanaka") -> User:
    return db_session.query(User).filter_by(user_id=user_id).one()


def _post_review(client: TestClient, room_id: str, feeling: str):
    return client.post(f"/api/rooms/{room_id}/reviews", json={"feeling": feeling})


def test_t01_hard_review_returns_accepted(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = make_room(client, db_session, member="u_tanaka")

    res = _post_review(client, room_id, "a_bit_hard")

    assert res.status_code == 200
    body = res.json()
    assert body["accepted"] is True
    assert body["message"] == REVIEW_MESSAGE
    assert body["profile_updated"] is True


def test_t02_hard_review_updates_walk_limit_and_trip_count(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = make_room(client, db_session, member="u_tanaka")
    before_walk = _get_user(db_session).walk_limit_min
    before_trips = _get_user(db_session).trip_count

    _post_review(client, room_id, "a_bit_hard")

    user = _get_user(db_session)
    assert user.walk_limit_min == round(before_walk * 0.85)
    assert user.trip_count == before_trips + 1


def test_t03_easy_review_lengthens_walk_limit(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = make_room(client, db_session, member="u_tanaka")
    before_walk = _get_user(db_session).walk_limit_min

    res = _post_review(client, room_id, "easy")

    assert res.status_code == 200
    assert res.json()["profile_updated"] is True
    assert _get_user(db_session).walk_limit_min == round(before_walk * 1.1)


def test_t04_just_right_keeps_walk_limit_but_counts_trip(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = make_room(client, db_session, member="u_tanaka")
    before_walk = _get_user(db_session).walk_limit_min
    before_trips = _get_user(db_session).trip_count

    res = _post_review(client, room_id, "just_right")

    assert res.status_code == 200
    assert res.json()["profile_updated"] is False
    user = _get_user(db_session)
    assert user.walk_limit_min == before_walk
    assert user.trip_count == before_trips + 1


def test_t05_walk_limit_clamped_to_minimum(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = make_room(client, db_session, member="u_tanaka")
    user = _get_user(db_session)
    user.walk_limit_min = 5
    db_session.commit()

    _post_review(client, room_id, "a_bit_hard")

    db_session.refresh(user)
    assert user.walk_limit_min == 5


def test_t06_walk_limit_clamped_to_maximum(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = make_room(client, db_session, member="u_tanaka")
    user = _get_user(db_session)
    user.walk_limit_min = 120
    db_session.commit()

    _post_review(client, room_id, "easy")

    db_session.refresh(user)
    assert user.walk_limit_min == 120


def test_t07_unauthenticated_returns_401(client: TestClient) -> None:
    # 認証必須なので、未認証なら room が無くても 401 (NOT_AUTHENTICATED) が返る。
    res = _post_review(client, "r_any", "just_right")

    assert res.status_code == 401


def test_t08_non_member_returns_404(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = make_room(client, db_session, member="u_tanaka")
    login_as("u_stranger")

    res = _post_review(client, room_id, "just_right")

    assert res.status_code == 404
    assert res.json()["code"] == "ROOM_NOT_FOUND"


def test_t09_nonexistent_room_returns_404(
    client: TestClient, login_as
) -> None:
    login_as("u_tanaka")

    res = _post_review(client, "r_none", "just_right")

    assert res.status_code == 404
    assert res.json()["code"] == "ROOM_NOT_FOUND"


def test_t10_invalid_feeling_returns_422(
    client: TestClient, login_as
) -> None:
    login_as("u_tanaka")

    res = _post_review(client, "r_any", "terrible")

    assert res.status_code == 422


def test_t11_response_has_no_personal_keys(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = make_room(client, db_session, member="u_tanaka")

    res = _post_review(client, room_id, "easy")

    assert res.status_code == 200
    body = res.json()
    assert "user_id" not in body
    assert "constraint" not in body
    assert "walk_limit_min" not in body
    assert "members" not in body