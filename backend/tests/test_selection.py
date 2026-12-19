from datetime import date, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.room import Room

BOOKING_MESSAGE = "デモのため、実際の予約や支払いは行われません。"


def make_confirmed_room(
    client: TestClient,
    db_session: Session,
    *,
    phase: str = "confirmed",
    organizer: str = "u_demo1",
    extra_members: list[str] | None = None,
) -> str:
    """Create a room via POST and set its phase directly on the DB row.

    The organizer (created by POST) is `organizer`. Extra (non-organizer)
    members are added via db_session.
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
    room.phase = phase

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
    return room_id


def insert_selection_room(db_session: Session) -> str:
    """Insert a confirmed room + organizer member directly via db_session."""
    room = Room(
        room_id="r_sel",
        invite_token="inv_sel",
        invite_code="100002",
        title=None,
        date=date.today() + timedelta(days=2),
        headcount=2,
        budget_per_person=20000,
        area="hakone",
        activity="onsen",
        nights=0,
        phase="confirmed",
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


def test_t01_selection_returns_200_and_booking(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(client, db_session, phase="confirmed")

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})

    assert res.status_code == 200
    body = res.json()
    assert body["selected_plan_id"] == "p_std"
    assert body["phase"] == "selected"
    assert body["booking"]["status"] == "mock"
    assert body["booking"]["message"] == BOOKING_MESSAGE


def test_t02_selected_plan_visible_in_room_detail(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(client, db_session, phase="confirmed")
    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})
    assert res.status_code == 200

    res = client.get(f"/api/rooms/{room_id}")

    assert res.status_code == 200
    body = res.json()
    assert body["selected_plan_id"] == "p_std"
    db_room = db_session.query(Room).filter_by(room_id=room_id).one()
    assert db_room.phase == "selected"


def test_t03_non_organizer_member_returns_403(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_demo1")
    room_id = make_confirmed_room(
        client, db_session, phase="confirmed", organizer="u_demo1",
        extra_members=["u_member"],
    )
    login_as("u_member")

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_easy"})

    assert res.status_code == 403
    body = res.json()
    assert body["code"] == "NOT_ORGANIZER"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t04_non_member_returns_404(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_demo1")
    room_id = make_confirmed_room(client, db_session, phase="confirmed")
    login_as("u_stranger")

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "ROOM_NOT_FOUND"


def test_t05_collecting_phase_returns_not_confirmed(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(client, db_session, phase="collecting")

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})

    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "NOT_CONFIRMED"


def test_t06_reselection_returns_200_and_changes_plan(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """プラン確定後（selected）でも再選択を許可し、プランを変更できる。"""
    room_id = make_confirmed_room(client, db_session, phase="confirmed")
    first = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})
    assert first.status_code == 200
    assert first.json()["selected_plan_id"] == "p_std"

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_easy"})

    assert res.status_code == 200
    body = res.json()
    assert body["selected_plan_id"] == "p_easy"
    assert body["phase"] == "selected"
    db_room = db_session.query(Room).filter_by(room_id=room_id).one()
    assert db_room.selected_plan_id == "p_easy"
    assert db_room.phase == "selected"


def test_t06b_reselection_blocked_after_traveling(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """旅の開始後（traveling）はプランを変更できない。"""
    room_id = make_confirmed_room(client, db_session, phase="selected")
    client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})
    room = db_session.query(Room).filter_by(room_id=room_id).one()
    room.phase = "traveling"
    db_session.commit()

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_easy"})

    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "NOT_CONFIRMED"


def test_t07_invalid_plan_id_returns_invalid_input(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(client, db_session, phase="confirmed")

    res = client.post(
        f"/api/rooms/{room_id}/selection", json={"plan_id": "p_invalid"}
    )

    assert res.status_code == 400
    body = res.json()
    assert body["code"] == "INVALID_INPUT"
    db_room = db_session.query(Room).filter_by(room_id=room_id).one()
    assert db_room.selected_plan_id is None
    assert db_room.phase == "confirmed"


def test_t08_unauthenticated_returns_401(
    client: TestClient, db_session: Session
) -> None:
    room_id = insert_selection_room(db_session)

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})

    assert res.status_code == 401
    body = res.json()
    assert body["code"] == "NOT_AUTHENTICATED"


def test_t09_nonexistent_room_returns_404(
    client: TestClient, logged_in
) -> None:
    res = client.post("/api/rooms/r_none/selection", json={"plan_id": "p_std"})

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "ROOM_NOT_FOUND"


def test_t10_response_has_no_personal_keys(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(client, db_session, phase="confirmed")

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})

    assert res.status_code == 200
    body = res.json()
    assert "user_id" not in body
    assert "constraint" not in body
    assert "members" not in body


# ---- R-BACK1: ハードコード定数化（挙動不変）----


def test_rback1_t03_selection_p_std_selected_and_mock_booking(
    client: TestClient, db_session: Session, logged_in
) -> None:
    import app.core.phases as phases

    room_id = make_confirmed_room(client, db_session, phase="confirmed")

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})

    assert res.status_code == 200
    body = res.json()
    assert body["phase"] == phases.PHASE_SELECTED
    assert body["booking"]["status"] == "mock"
    assert (
        db_session.query(Room).filter_by(room_id=room_id).one().phase
        == phases.PHASE_SELECTED
    )


def test_rback1_t08_invalid_plan_id_returns_invalid_input(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(client, db_session, phase="confirmed")

    res = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_xxx"})

    assert res.status_code == 400
    body = res.json()
    assert body["code"] == "INVALID_INPUT"
    db_room = db_session.query(Room).filter_by(room_id=room_id).one()
    assert db_room.selected_plan_id is None
    assert db_room.phase == "confirmed"


def _rest_count(timeline: list | None) -> int:
    return sum(1 for it in (timeline or []) if it.get("type") == "rest")


def test_selection_folds_add_rest_count_into_selected_timeline(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """/recommend で足した休憩が決定時に selected_timeline へ引き継がれる（回帰）。

    add_rest_count なしで決定した素の timeline の休憩数に対し、
    add_rest_count=2 で決定すると +2 件の休憩が保存されることを確認する。
    """
    room_id = make_confirmed_room(client, db_session, phase="confirmed")

    base = client.post(f"/api/rooms/{room_id}/selection", json={"plan_id": "p_std"})
    assert base.status_code == 200
    base_rests = _rest_count(
        db_session.query(Room).filter_by(room_id=room_id).one().selected_timeline
    )

    room_id2 = make_confirmed_room(client, db_session, phase="confirmed")
    res = client.post(
        f"/api/rooms/{room_id2}/selection",
        json={"plan_id": "p_std", "add_rest_count": 2},
    )
    assert res.status_code == 200
    rest_timeline = (
        db_session.query(Room).filter_by(room_id=room_id2).one().selected_timeline
    )
    assert _rest_count(rest_timeline) == base_rests + 2


def test_selection_rejects_out_of_range_add_rest_count(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """add_rest_count が範囲外（0..20）だと 422 になり、決定されない（testspec T-S03）。"""
    for bad in (-1, 21):
        room_id = make_confirmed_room(client, db_session, phase="confirmed")
        res = client.post(
            f"/api/rooms/{room_id}/selection",
            json={"plan_id": "p_std", "add_rest_count": bad},
        )
        assert res.status_code == 422, f"add_rest_count={bad}"
        db_room = db_session.query(Room).filter_by(room_id=room_id).one()
        assert db_room.selected_plan_id is None
        assert db_room.phase == "confirmed"
