from datetime import date, datetime, time, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.room import Room
from app.models.user import User

from tests.test_rooms import valid_payload

TRAVELING = "traveling"
SELECTED = "selected"


def _create_room_with_members(client: TestClient, db: Session, count: int = 3) -> str:
    """Create a room and append extra members so the room has `count` total members."""
    res = client.post("/api/rooms", json=valid_payload())
    assert res.status_code == 201
    room_id = res.json()["room_id"]

    room = db.query(Room).filter_by(room_id=room_id).one()
    existing = db.query(Member).filter_by(room_id=room_id).count()
    base = datetime.now()
    for i in range(count - existing):
        db.add(
            Member(
                user_id=f"u_extra{i}",
                room_id=room_id,
                is_organizer=False,
                joined_at=base + timedelta(minutes=i + 1),
            )
        )
    db.commit()
    return room_id


def _set_phase(db: Session, room_id: str, phase: str) -> None:
    room = db.query(Room).filter_by(room_id=room_id).one()
    room.phase = phase
    db.commit()


def _switch_to_traveling(client: TestClient, db: Session, room_id: str) -> None:
    """Force phase `selected` in DB, then flip to traveling via clock."""
    _set_phase(db, room_id, SELECTED)
    res = client.post("/api/_mock/clock", json={"room_id": room_id, "advance_min": 10})
    assert res.status_code == 200


def test_t01_steps_single_member_accumulates(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _switch_to_traveling(client, db_session, room_id)

    res = client.post(
        "/api/_mock/steps",
        json={"room_id": room_id, "member_index": 1, "add_steps": 600},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["cumulative_steps"] == [0, 600, 0]
    assert body["triggered_events"] == []
    member = (
        db_session.query(Member)
        .filter_by(room_id=room_id)
        .order_by(Member.joined_at.asc())
        .all()[1]
    )
    assert member.cumulative_steps == 600


def test_t02_steps_all_members_accumulate(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _switch_to_traveling(client, db_session, room_id)

    res = client.post(
        "/api/_mock/steps",
        json={"room_id": room_id, "member_index": None, "add_steps": 300},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["cumulative_steps"] == [300, 300, 300]
    assert body["triggered_events"] == []


def test_t03_clock_switches_phase_and_returns_server_time(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _set_phase(db_session, room_id, SELECTED)

    res = client.post(
        "/api/_mock/clock", json={"room_id": room_id, "advance_min": 30}
    )

    assert res.status_code == 200
    body = res.json()
    room_date = db_session.query(Room).filter_by(room_id=room_id).one().date
    expected = datetime.combine(room_date, time(9, 0)) + timedelta(minutes=30)
    assert datetime.fromisoformat(body["server_time"]) == expected
    assert body["triggered_events"] == []
    assert (
        db_session.query(Room).filter_by(room_id=room_id).one().phase == TRAVELING
    )


def test_t04_clock_accumulates_virtual_clock(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _switch_to_traveling(client, db_session, room_id)
    db_session.query(Room).filter_by(room_id=room_id).update({"virtual_clock": 0})
    db_session.commit()

    res1 = client.post(
        "/api/_mock/clock", json={"room_id": room_id, "advance_min": 30}
    )
    res2 = client.post(
        "/api/_mock/clock", json={"room_id": room_id, "advance_min": 45}
    )

    assert res1.status_code == 200
    assert res2.status_code == 200
    t1 = datetime.fromisoformat(res1.json()["server_time"])
    t2 = datetime.fromisoformat(res2.json()["server_time"])
    assert t2 == t1 + timedelta(minutes=45)
    assert db_session.query(Room).filter_by(room_id=room_id).one().virtual_clock == 75


def test_t05_steps_unknown_room_returns_404(
    client: TestClient, logged_in
) -> None:
    res = client.post(
        "/api/_mock/steps",
        json={"room_id": "r_xxxx", "member_index": None, "add_steps": 100},
    )

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "ROOM_NOT_FOUND"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t06_steps_non_traveling_returns_409(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _set_phase(db_session, room_id, SELECTED)

    res = client.post(
        "/api/_mock/steps",
        json={"room_id": room_id, "member_index": None, "add_steps": 100},
    )

    assert res.status_code == 409
    assert res.json()["code"] == "ROOM_CLOSED"


def test_t07_steps_negative_add_returns_400(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _switch_to_traveling(client, db_session, room_id)

    res = client.post(
        "/api/_mock/steps",
        json={"room_id": room_id, "member_index": None, "add_steps": -10},
    )

    assert res.status_code == 400
    assert res.json()["code"] == "INVALID_INPUT"


def test_t08_steps_member_index_out_of_range_returns_400(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _switch_to_traveling(client, db_session, room_id)

    res = client.post(
        "/api/_mock/steps",
        json={"room_id": room_id, "member_index": 3, "add_steps": 100},
    )

    assert res.status_code == 400
    assert res.json()["code"] == "INVALID_INPUT"
    members = db_session.query(Member).filter_by(room_id=room_id).all()
    assert all(member.cumulative_steps == 0 for member in members)


def test_t09_reset_clears_rooms_members_and_reseeds_users(
    client: TestClient, db_session: Session, logged_in
) -> None:
    _create_room_with_members(client, db_session)

    res = client.post("/api/_mock/reset")

    assert res.status_code == 200
    assert res.json() == {"reset": True}
    assert db_session.query(Room).count() == 6
    assert db_session.query(Member).count() > 0

    users = db_session.query(User.user_id).all()
    assert {u for (u,) in users} == {
        "u_tanaka",
        "u_suzuki",
        "u_sato",
        "u_yamada",
        "u_nakamura",
        "u_ito",
        "u_kobayashi",
        "u_watanabe",
    }


def test_t10_clock_zero_advance_returns_400(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _set_phase(db_session, room_id, SELECTED)

    res = client.post(
        "/api/_mock/clock", json={"room_id": room_id, "advance_min": 0}
    )

    assert res.status_code == 400
    assert res.json()["code"] == "INVALID_INPUT"
    assert (
        db_session.query(Room).filter_by(room_id=room_id).one().phase == SELECTED
    )


def test_t11_steps_response_has_no_personal_keys(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _switch_to_traveling(client, db_session, room_id)

    res = client.post(
        "/api/_mock/steps",
        json={"room_id": room_id, "member_index": None, "add_steps": 100},
    )

    assert res.status_code == 200
    body = res.json()
    for key in ("user_id", "display_name", "constraint"):
        assert key not in body
    assert body["cumulative_steps"] == [100, 100, 100]
    assert all(isinstance(v, int) for v in body["cumulative_steps"])


# ---- R-BACK1: ハードコード定数化（挙動不変）----


def test_rback1_t04_mock_clock_uses_day_start_time_0900(
    client: TestClient, db_session: Session, logged_in
) -> None:
    from app.core.plans import DAY_START_TIME

    room_id = _create_room_with_members(client, db_session)
    _set_phase(db_session, room_id, SELECTED)

    res = client.post(
        "/api/_mock/clock", json={"room_id": room_id, "advance_min": 30}
    )

    assert res.status_code == 200
    assert DAY_START_TIME == "09:00"
    start_hh, start_mm = (int(x) for x in DAY_START_TIME.split(":"))
    room_date = db_session.query(Room).filter_by(room_id=room_id).one().date
    expected = datetime.combine(room_date, time(start_hh, start_mm)) + timedelta(
        minutes=30
    )
    assert datetime.fromisoformat(res.json()["server_time"]) == expected
    assert (
        db_session.query(Room).filter_by(room_id=room_id).one().phase == TRAVELING
    )


def test_t12_rest_creates_rest_suggestion_event(
    client: TestClient, db_session: Session, logged_in
) -> None:
    from app.models.live_event import LiveEvent

    room_id = _create_room_with_members(client, db_session)
    _switch_to_traveling(client, db_session, room_id)
    before = db_session.query(LiveEvent).filter_by(room_id=room_id).count()

    res = client.post("/api/_mock/rest", json={"room_id": room_id})

    assert res.status_code == 200
    body = res.json()
    assert body["event_type"] == "rest_suggestion"
    assert body["message"] == "そろそろ休憩しませんか"
    assert body["triggered"] is True
    assert body["action"]["spot_id"] == "spot_hakone_cafe_r"
    assert "Cafe R" in body["action"]["label"]
    events = (
        db_session.query(LiveEvent)
        .filter_by(room_id=room_id)
        .order_by(LiveEvent.id.asc())
        .all()
    )
    assert len(events) == before + 1
    assert events[-1].type == "rest_suggestion"


def test_t13_rest_refires_on_every_call(
    client: TestClient, db_session: Session, logged_in
) -> None:
    from app.models.live_event import LiveEvent

    room_id = _create_room_with_members(client, db_session)
    _switch_to_traveling(client, db_session, room_id)

    client.post("/api/_mock/rest", json={"room_id": room_id})
    client.post("/api/_mock/rest", json={"room_id": room_id})
    count = (
        db_session.query(LiveEvent).filter_by(room_id=room_id).count()
    )

    assert count == 2


def test_t14_rest_non_traveling_returns_409(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = _create_room_with_members(client, db_session)
    _set_phase(db_session, room_id, SELECTED)

    res = client.post("/api/_mock/rest", json={"room_id": room_id})

    assert res.status_code == 409
    assert res.json()["code"] == "ROOM_CLOSED"