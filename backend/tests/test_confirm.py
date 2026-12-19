from datetime import date, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.room import Room

DUMMY_CONSTRAINT = {"walk_limit_min": 30}


def make_room_in_collecting(
    client: TestClient,
    db_session: Session,
    *,
    organizer: str = "u_demo1",
    extra_members: list[str] | None = None,
    answered: int = 0,
) -> str:
    """Create a room in `collecting` and optionally add members/answers.

    The organizer (created by POST) is `organizer`. Extra (non-organizer)
    members are added via db_session. Constraints are set directly on the
    first `answered` members to simulate answered_count without the API.
    """
    res = client.post(
        "/api/rooms",
        json={
            "date": (date.today() + timedelta(days=2)).isoformat(),
            "headcount": max(2, 1 + len(extra_members or [])),
            "budget_per_person": 20000,
            "area": "hakone",
        },
    )
    assert res.status_code == 201
    room_id = res.json()["room_id"]

    room = db_session.query(Room).filter_by(room_id=room_id).one()
    assert room.phase == "collecting"

    org = (
        db_session.query(Member)
        .filter_by(room_id=room_id, is_organizer=True)
        .one()
    )
    org.user_id = organizer

    now = datetime.now()
    for uid in extra_members or []:
        db_session.add(
            Member(
                user_id=uid,
                room_id=room_id,
                is_organizer=False,
                joined_at=now,
            )
        )
    db_session.commit()

    members = [org.user_id] + (extra_members or [])
    for uid in members[:answered]:
        member = (
            db_session.query(Member)
            .filter_by(room_id=room_id, user_id=uid)
            .one()
        )
        member.constraint = DUMMY_CONSTRAINT
    db_session.commit()
    return room_id


def insert_confirm_room(db_session: Session) -> str:
    """Insert a collecting room + organizer member directly via db_session.

    Used by auth-less tests where creating via POST would itself require a
    login.
    """
    room = Room(
        room_id="r_confirm_direct",
        invite_token="inv_confirm_direct",
        invite_code="100004",
        title=None,
        date=date.today() + timedelta(days=2),
        headcount=2,
        budget_per_person=20000,
        area="hakone",
        activity="onsen",
        nights=0,
        phase="collecting",
        expires_at=datetime.now() + timedelta(days=7),
        created_at=datetime.now(),
    )
    db_session.add(room)
    db_session.flush()
    db_session.add(
        Member(
            user_id="u_demo1",
            room_id=room.room_id,
            is_organizer=True,
            joined_at=datetime.now(),
        )
    )
    db_session.commit()
    return room.room_id


def test_t01_all_answered_confirms_with_counts(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_room_in_collecting(
        client, db_session, extra_members=["u_member"], answered=2
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 200
    body = res.json()
    assert body["phase"] == "confirmed"
    assert body["member_count"] == 2
    assert body["answered_count"] == 2
    assert body["unanswered_count"] == 0


def test_t02_partial_answer_confirms_and_persists(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_room_in_collecting(
        client, db_session, extra_members=["u_member"], answered=1
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 200
    body = res.json()
    assert body["member_count"] == 2
    assert body["answered_count"] == 1
    assert body["unanswered_count"] == 1

    db_room = db_session.query(Room).filter_by(room_id=room_id).one()
    assert db_room.phase == "confirmed"


def test_t03_no_answers_returns_not_enough(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_room_in_collecting(client, db_session)

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "NOT_ENOUGH_ANSWERS"
    db_room = db_session.query(Room).filter_by(room_id=room_id).one()
    assert db_room.phase == "collecting"


def test_t04_non_organizer_returns_403(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_demo1")
    room_id = make_room_in_collecting(
        client, db_session, organizer="u_demo1", extra_members=["u_member"]
    )
    login_as("u_member")

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 403
    body = res.json()
    assert body["code"] == "NOT_ORGANIZER"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t05_non_member_returns_404(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_demo1")
    room_id = make_room_in_collecting(client, db_session)
    login_as("u_stranger")

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "ROOM_NOT_FOUND"


def test_t06_nonexistent_room_returns_404(
    client: TestClient, logged_in
) -> None:
    res = client.post("/api/rooms/r_nope/confirm")

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "ROOM_NOT_FOUND"


def test_t07_unauthenticated_returns_401(
    client: TestClient, db_session: Session
) -> None:
    room_id = insert_confirm_room(db_session)

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 401
    body = res.json()
    assert body["code"] == "NOT_AUTHENTICATED"


def test_t08_confirmed_room_reconfirm_returns_conflict(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_room_in_collecting(
        client, db_session, extra_members=["u_member"], answered=1
    )
    first = client.post(f"/api/rooms/{room_id}/confirm")
    assert first.status_code == 200

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 409
    body = res.json()
    assert body["code"] == "ALREADY_CONFIRMED"
    db_room = db_session.query(Room).filter_by(room_id=room_id).one()
    assert db_room.phase == "confirmed"


def test_t09_confirm_stops_join_with_room_closed(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_demo1")
    room_id = make_room_in_collecting(
        client, db_session, extra_members=["u_member"], answered=1
    )
    res = client.post(f"/api/rooms/{room_id}/confirm")
    assert res.status_code == 200

    invite_token = (
        db_session.query(Room).filter_by(room_id=room_id).one().invite_token
    )
    login_as("u_stranger")
    res = client.post(
        f"/api/rooms/{room_id}/join", json={"invite_token": invite_token}
    )

    assert res.status_code == 409
    body = res.json()
    assert body["code"] == "ROOM_CLOSED"


def test_t10_response_has_no_personal_keys(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_room_in_collecting(
        client, db_session, extra_members=["u_member"], answered=1
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 200
    body = res.json()
    assert set(body.keys()) == {"phase", "member_count", "answered_count", "unanswered_count"}
    for key in ("user_id", "constraint", "members"):
        assert key not in body