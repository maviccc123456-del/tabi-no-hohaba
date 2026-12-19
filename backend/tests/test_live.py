from datetime import date, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.live_event import LiveEvent
from app.models.member import Member
from app.models.room import Room


def seed_traveling_room(db: Session) -> str:
    room_id = "r_live"
    room = Room(
        room_id=room_id,
        invite_token="inv_live",
        invite_code="100003",
        title="当日の旅",
        date=date.today(),
        headcount=3,
        budget_per_person=20000,
        area="hakone",
        activity="onsen",
        nights=0,
        phase="traveling",
        selected_plan_id="p_std",
        virtual_clock=10,
        expires_at=datetime.now() + timedelta(days=1),
        created_at=datetime.now(),
    )
    joined_at = datetime.now()
    members = [
        Member(
            user_id=user_id,
            room_id=room_id,
            is_organizer=index == 0,
            constraint={"walk_limit_min": 30, "break_every_min": 90},
            cumulative_steps=0,
            joined_at=joined_at + timedelta(seconds=index),
        )
        for index, user_id in enumerate(("u_demo1", "u_demo2", "u_demo3"))
    ]
    db.add(room)
    db.add_all(members)
    db.commit()
    return room_id


def set_steps(db: Session, room_id: str, values: list[int]) -> None:
    members = (
        db.query(Member)
        .filter_by(room_id=room_id)
        .order_by(Member.joined_at.asc())
        .all()
    )
    for member, value in zip(members, values, strict=True):
        member.cumulative_steps = value
    db.commit()


def test_live_returns_current_state(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = seed_traveling_room(db_session)

    response = client.get(f"/api/rooms/{room_id}/live")

    assert response.status_code == 200
    assert response.json()["events"] == []
    assert response.json()["next_since"] == "0"
    assert response.json()["state"] == {
        "cumulative_steps": 0,
        "since_last_rest_min": 10,
    }


def test_step_gap_creates_anonymous_event(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = seed_traveling_room(db_session)
    set_steps(db_session, room_id, [1200, 200, 200])

    response = client.get(f"/api/rooms/{room_id}/live")

    assert response.status_code == 200
    event = response.json()["events"][0]
    assert event["type"] == "pace_gap"
    assert event["message"] == "少し間隔が開いています"
    assert all(name not in event["message"] for name in ("田中", "鈴木", "佐藤"))


def test_since_returns_only_new_events(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = seed_traveling_room(db_session)
    set_steps(db_session, room_id, [1200, 200, 200])
    first = client.get(f"/api/rooms/{room_id}/live").json()

    second = client.get(
        f"/api/rooms/{room_id}/live", params={"since": first["next_since"]}
    )

    assert second.status_code == 200
    assert second.json()["events"] == []
    assert second.json()["next_since"] == first["next_since"]


def test_priority_prefers_pace_gap_over_rest(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = seed_traveling_room(db_session)
    room = db_session.query(Room).filter_by(room_id=room_id).one()
    room.virtual_clock = 100
    set_steps(db_session, room_id, [1200, 200, 200])

    response = client.get(f"/api/rooms/{room_id}/live")

    assert response.status_code == 200
    assert [event["type"] for event in response.json()["events"]] == ["pace_gap"]


def test_cooldown_delays_second_event(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = seed_traveling_room(db_session)
    room = db_session.query(Room).filter_by(room_id=room_id).one()
    room.virtual_clock = 100
    set_steps(db_session, room_id, [1200, 200, 200])
    first = client.get(f"/api/rooms/{room_id}/live").json()

    immediate = client.get(
        f"/api/rooms/{room_id}/live", params={"since": first["next_since"]}
    )
    assert immediate.json()["events"] == []

    room.virtual_clock += 1
    db_session.commit()
    after_cooldown = client.get(
        f"/api/rooms/{room_id}/live", params={"since": first["next_since"]}
    )
    after_event = after_cooldown.json()["events"][0]
    assert after_event["type"] == "rest_suggestion"
    # 休憩案（カフェ）が action に付く
    assert after_event["action"]["spot_id"] == "spot_hakone_cafe_r"
    assert "Cafe R" in after_event["action"]["label"]


def test_invalid_since_returns_400(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = seed_traveling_room(db_session)

    response = client.get(f"/api/rooms/{room_id}/live", params={"since": "bad"})

    assert response.status_code == 400
    assert response.json()["code"] == "INVALID_INPUT"
    assert db_session.query(LiveEvent).count() == 0


# ---- R-BACK1: ハードコード定数化（挙動不変）----


def test_rback1_t05_pace_gap_anonymous_message(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = seed_traveling_room(db_session)
    set_steps(db_session, room_id, [1200, 200, 200])

    response = client.get(f"/api/rooms/{room_id}/live")

    assert response.status_code == 200
    event = response.json()["events"][0]
    assert event["type"] == "pace_gap"
    assert event["message"] == "少し間隔が開いています"
    assert all(name not in event["message"] for name in ("田中", "鈴木", "佐藤"))
