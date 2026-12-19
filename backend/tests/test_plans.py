from datetime import date, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.room import Room

DEFAULT = {
    "walk_limit_min": 30,
    "stairs_ok": True,
    "toilet_frequent": False,
    "hearing_support": False,
    "break_every_min": 90,
    "tapped_parts": [],
}


def make_confirmed_room(
    client: TestClient,
    db_session: Session,
    *,
    area: str = "hakone",
    nights: int = 0,
    constraints: list[dict | None] | None = None,
) -> str:
    """Create a room, set it to confirmed, and write constraints on members.

    The list length of `constraints` determines the number of members.
    Unanswered members should be passed as explicit ``None`` entries.
    """
    count = max(1, len(constraints or [1]))
    res = client.post(
        "/api/rooms",
        json={
            "date": (date.today() + timedelta(days=2)).isoformat(),
            "headcount": max(2, count),
            "budget_per_person": 20000,
            "area": area,
            "nights": nights,
        },
    )
    assert res.status_code == 201
    room = db_session.query(Room).filter_by(room_id=res.json()["room_id"]).one()
    room.phase = "confirmed"

    org = (
        db_session.query(Member)
        .filter_by(room_id=room.room_id, is_organizer=True)
        .one()
    )
    org.constraint = (constraints or [None])[0]
    for i in range(1, count):
        db_session.add(
            Member(
                user_id=f"u_m{i}",
                room_id=room.room_id,
                is_organizer=False,
                constraint=(constraints[i] if constraints else None),
                joined_at=datetime.now(),
            )
        )
    db_session.commit()
    return room.room_id


def insert_confirmed_room(
    db_session: Session,
    *,
    area: str = "hakone",
    nights: int = 0,
    headcount: int = 4,
    constraints: list[dict | None] | None = None,
) -> str:
    """Insert room + members directly for paths that must skip the auth gate."""
    constraints = constraints or [None]
    room = Room(
        room_id="r_direct",
        invite_token="inv_direct",
        invite_code="100001",
        title=None,
        date=date.today() + timedelta(days=2),
        headcount=headcount,
        budget_per_person=20000,
        area=area,
        activity="onsen",
        nights=nights,
        phase="confirmed",
        expires_at=datetime.now() + timedelta(days=7),
        created_at=datetime.now(),
    )
    db_session.add(room)
    db_session.flush()
    for i, c in enumerate(constraints):
        db_session.add(
            Member(
                user_id="u_demo1" if i == 0 else f"u_m{i}",
                room_id=room.room_id,
                is_organizer=i == 0,
                constraint=c,
                joined_at=datetime.now(),
            )
        )
    db_session.commit()
    return room.room_id


def test_t01_returns_exactly_three_plans(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(
        client, db_session, area="hakone", constraints=[DEFAULT, DEFAULT, DEFAULT]
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 200
    body = res.json()
    assert isinstance(body["plans"], list)
    assert len(body["plans"]) == 3
    assert {p["plan_id"] for p in body["plans"]} == {"p_easy", "p_std", "p_full"}


def test_t02_group_summary_and_breakdown_present(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(
        client, db_session, area="hakone", constraints=[DEFAULT, DEFAULT, DEFAULT]
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 200
    body = res.json()
    gs = body["group_summary"]
    for key in ("max_walk_min", "stairs_ok", "break_every_min", "toilet_priority", "based_on"):
        assert key in gs
    for plan in body["plans"]:
        bd = plan["breakdown"]
        for key in ("steps", "move_min", "rests", "cost", "stairs_count"):
            assert key in bd


def test_t03_stairs_folds_to_all(
    client: TestClient, db_session: Session, logged_in
) -> None:
    constrained = {**DEFAULT, "stairs_ok": False}
    room_id = make_confirmed_room(
        client, db_session, area="hakone", constraints=[DEFAULT, constrained, DEFAULT]
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 200
    body = res.json()
    assert body["group_summary"]["stairs_ok"] is False
    assert body["group_summary"]["based_on"] == "参加者3名の回答"


def test_t04_relaxation_applied_for_shuttle(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(
        client, db_session, area="kawagoe", nights=1, constraints=[DEFAULT, DEFAULT, DEFAULT]
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 200
    body = res.json()
    relaxation = body["relaxation"]
    assert relaxation["applied"] is True
    assert "shuttle_required" in relaxation["steps"]
    assert isinstance(relaxation["message"], str) and relaxation["message"] != ""


def test_t05_no_candidate_after_all_relaxation(
    client: TestClient, db_session: Session, logged_in
) -> None:
    impossible = {**DEFAULT, "walk_limit_min": 1}
    room_id = make_confirmed_room(
        client,
        db_session,
        area="hakone",
        constraints=[impossible, impossible, impossible],
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "NO_CANDIDATE"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t06_not_confirmed_when_collecting(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(
        client, db_session, area="hakone", constraints=[DEFAULT, DEFAULT, DEFAULT]
    )
    room = db_session.query(Room).filter_by(room_id=room_id).one()
    room.phase = "collecting"
    db_session.commit()
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 422
    assert res.json()["code"] == "NOT_CONFIRMED"


def test_t07_unauthenticated_returns_not_authenticated(
    client: TestClient, db_session: Session
) -> None:
    room_id = insert_confirmed_room(
        db_session, area="hakone", constraints=[DEFAULT, DEFAULT, DEFAULT]
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 401
    body = res.json()
    assert body["code"] == "NOT_AUTHENTICATED"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t08_group_summary_hidden_when_under_three(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(
        client, db_session, area="hakone", constraints=[DEFAULT, DEFAULT]
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 200
    gs = res.json()["group_summary"]
    for key in ("max_walk_min", "stairs_ok", "break_every_min", "toilet_priority"):
        assert key not in gs
    assert "based_on" in gs


def test_t09_room_not_found(client: TestClient, logged_in) -> None:
    res = client.get("/api/rooms/r_none/plans")
    assert res.status_code == 404
    assert res.json()["code"] == "ROOM_NOT_FOUND"


def test_t03_area_set_confirm_then_plans_returns_three(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """行き先を設定 → confirm → GET plans で 3プラン返る。"""
    payload = {
        "date": (date.today() + timedelta(days=2)).isoformat(),
        "headcount": 2,
        "budget_per_person": 20000,
    }
    res = client.post("/api/rooms", json=payload)
    assert res.status_code == 201
    room_id = res.json()["room_id"]

    res = client.put(f"/api/rooms/{room_id}/area", json={"area": "hakone"})
    assert res.status_code == 200
    assert res.json()["area"] == "hakone"

    room = db_session.query(Room).filter_by(room_id=room_id).one()
    room.phase = "confirmed"
    org = (
        db_session.query(Member)
        .filter_by(room_id=room_id, is_organizer=True)
        .one()
    )
    org.constraint = DEFAULT
    db_session.commit()

    res = client.get(f"/api/rooms/{room_id}/plans")

    assert res.status_code == 200
    body = res.json()
    assert {p["plan_id"] for p in body["plans"]} == {"p_easy", "p_std", "p_full"}


def test_t05_plans_without_area_returns_area_not_set(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(
        client, db_session, area=None, constraints=[DEFAULT, DEFAULT, DEFAULT]
    )

    res = client.get(f"/api/rooms/{room_id}/plans")

    assert res.status_code == 422
    assert res.json()["code"] == "AREA_NOT_SET"


def test_t11_excluded_hotels_zero_on_day_trip(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(
        client, db_session, area="hakone", nights=0, constraints=[DEFAULT, DEFAULT, DEFAULT]
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 200
    body = res.json()
    assert body["excluded"]["hotels"] == 0


def test_t12_excluded_hotels_positive_on_overnight(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(
        client, db_session, area="hakone", nights=1, constraints=[DEFAULT, DEFAULT, DEFAULT]
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 200
    body = res.json()
    assert body["excluded"]["hotels"] > 0


def test_t10_no_personal_keys_in_response(
    client: TestClient, db_session: Session, logged_in
) -> None:
    room_id = make_confirmed_room(
        client, db_session, area="hakone", constraints=[DEFAULT, DEFAULT, DEFAULT]
    )
    res = client.get(f"/api/rooms/{room_id}/plans")
    assert res.status_code == 200
    text = res.text
    assert "user_id" not in text
    assert "constraint" not in text


# ---- R-BACK1: ハードコード定数化（挙動不変）----


def test_rback1_t09_no_candidate_after_relaxation_422(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """最低歩数でも候補ゼロなら、緩和後の残り制約が全て緩んでも 422 のまま（数値不変）。"""
    impossible = {**DEFAULT, "walk_limit_min": 1}
    room_id = make_confirmed_room(
        client,
        db_session,
        area="hakone",
        constraints=[impossible, impossible, impossible],
    )

    res = client.get(f"/api/rooms/{room_id}/plans")

    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "NO_CANDIDATE"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_rback1_t10_confirmed_room_plans_accessible(
    client: TestClient, db_session: Session, logged_in
) -> None:
    """confirmed（未プラン）ルームで GET /plans が 200 になること（指摘#1 回帰防止）。

    PLAN_ACCESSIBLE_PHASES に confirmed が含まれていること、かつ
    collecting を除外する NOT_CONFIRMED が confirmed に誤適用されないことを検証する。
    """
    import app.core.phases as phases

    assert "confirmed" in phases.PLAN_ACCESSIBLE_PHASES
    room_id = make_confirmed_room(
        client, db_session, area="hakone", constraints=[DEFAULT, DEFAULT, DEFAULT]
    )
    room = db_session.query(Room).filter_by(room_id=room_id).one()
    assert room.phase == "confirmed"

    res = client.get(f"/api/rooms/{room_id}/plans")

    assert res.status_code == 200
    body = res.json()
    assert body.get("code") != "NOT_CONFIRMED"
    assert {p["plan_id"] for p in body["plans"]} == {
        "p_easy",
        "p_std",
        "p_full",
    }