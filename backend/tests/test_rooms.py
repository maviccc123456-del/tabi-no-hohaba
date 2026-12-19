import re
from datetime import date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.room import Room

_CONSTRAINT = {
    "walk_limit_min": 30,
    "stairs_ok": True,
    "toilet_frequent": False,
    "hearing_support": False,
    "break_every_min": 90,
    "tapped_parts": [],
}


def valid_payload(days: int = 1) -> dict:
    """Build a valid body with date `days` away from today."""
    return {
        "date": (date.today() + timedelta(days=days)).isoformat(),
        "headcount": 4,
        "budget_per_person": 20000,
        "area": "hakone",
    }


def test_t01_creates_room(client: TestClient, logged_in) -> None:
    res = client.post("/api/rooms", json=valid_payload())

    assert res.status_code == 201
    body = res.json()
    assert isinstance(body["room_id"], str) and body["room_id"] != ""
    assert isinstance(body["invite_token"], str) and body["invite_token"] != ""
    assert body["phase"] == "collecting"
    assert body["invite_url"] == f"/invites/{body['invite_token']}"


def test_t02_inserts_member_for_organizer(
    client: TestClient, db_session: Session, logged_in
) -> None:
    client.post("/api/rooms", json=valid_payload())

    members = db_session.query(Member).all()
    assert len(members) == 1
    assert members[0].user_id == "u_demo1"
    assert members[0].is_organizer is True


def test_t03_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.post("/api/rooms", json=valid_payload())

    assert res.status_code == 401
    body = res.json()
    assert body["code"] == "NOT_AUTHENTICATED"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t04_headcount_too_large_returns_422(
    client: TestClient, db_session: Session, logged_in
) -> None:
    before = db_session.query(Room).count()
    payload = {**valid_payload(), "headcount": 9}
    res = client.post("/api/rooms", json=payload)

    assert res.status_code == 422
    assert db_session.query(Room).count() == before


def test_t05_min_boundaries_returns_201(client: TestClient, logged_in) -> None:
    payload = {**valid_payload(), "headcount": 2, "budget_per_person": 5000}
    res = client.post("/api/rooms", json=payload)

    assert res.status_code == 201
    body = res.json()
    assert body["room_id"] != ""
    assert body["invite_token"] != ""


def test_t06_max_boundaries_returns_201(client: TestClient, logged_in) -> None:
    payload = {**valid_payload(), "headcount": 8, "budget_per_person": 100000}
    res = client.post("/api/rooms", json=payload)

    assert res.status_code == 201
    body = res.json()
    assert body["room_id"] != ""
    assert body["invite_token"] != ""


def test_t07_defaults_activity_and_nights(
    client: TestClient, db_session: Session, logged_in
) -> None:
    res = client.post("/api/rooms", json=valid_payload())

    assert res.status_code == 201
    room = db_session.query(Room).one()
    assert room.activity == "onsen"
    assert room.nights == 0


@pytest.mark.parametrize(
    "override",
    [
        {"area": ""},
        {"area": "   "},
        {"nights": -1},
        {"activity": "ラーメン"},
    ],
)
def test_t08_invalid_input_returns_422(
    client: TestClient, db_session: Session, logged_in, override: dict
) -> None:
    before = db_session.query(Room).count()
    payload = {**valid_payload(), **override}
    res = client.post("/api/rooms", json=payload)

    assert res.status_code == 422
    assert db_session.query(Room).count() == before


def test_t09_past_date_returns_422(
    client: TestClient, db_session: Session, logged_in
) -> None:
    before = db_session.query(Room).count()
    payload = {**valid_payload(days=-1)}
    res = client.post("/api/rooms", json=payload)

    assert res.status_code == 422
    assert db_session.query(Room).count() == before


def test_t10_response_has_no_personal_keys(
    client: TestClient, logged_in
) -> None:
    res = client.post("/api/rooms", json=valid_payload())
    body = res.json()

    assert "members" not in body
    assert "user_id" not in body
    assert "is_organizer" not in body


def _create_room(client: TestClient) -> dict:
    """Create a room via POST /api/rooms and return its response body."""
    res = client.post("/api/rooms", json=valid_payload())
    assert res.status_code == 201
    return res.json()


def test_t01_get_room_returns_detail(
    client: TestClient, db_session: Session, logged_in
) -> None:
    created = _create_room(client)

    res = client.get(f"/api/rooms/{created['room_id']}")

    assert res.status_code == 200
    body = res.json()
    assert body["room_id"] == created["room_id"]
    assert body["phase"] == "collecting"
    assert body["headcount"] == 4
    assert body["date"] == (date.today() + timedelta(days=1)).isoformat()
    assert body["is_organizer"] is True
    assert body["joined_count"] == 1


def test_t01b_organizer_gets_invite_code_and_url(
    client: TestClient, logged_in
) -> None:
    created = _create_room(client)

    res = client.get(f"/api/rooms/{created['room_id']}")

    assert res.status_code == 200
    body = res.json()
    assert re.fullmatch(r"\d{6}", body["invite_code"])
    assert body["invite_url"].startswith("/invites/")
    assert body["invite_code"] == created["invite_code"]


def test_t02b_non_organizer_gets_null_invite(
    client: TestClient, login_as
) -> None:
    login_as("u_demo1")
    created = _create_room(client)

    login_as("u_demo2")
    join_res = client.post(
        f"/api/rooms/{created['room_id']}/join",
        json={"invite_token": created["invite_token"]},
    )
    assert join_res.status_code == 200

    res = client.get(f"/api/rooms/{created['room_id']}")

    assert res.status_code == 200
    body = res.json()
    assert body["is_organizer"] is False
    assert body["invite_code"] is None
    assert body["invite_url"] is None


def test_t02_title_falls_back_to_area_name(
    client: TestClient, logged_in
) -> None:
    created = _create_room(client)

    res = client.get(f"/api/rooms/{created['room_id']}")

    assert res.status_code == 200
    body = res.json()
    assert body["area_name"] == "箱根"
    assert body["title"] == "箱根の旅"


def test_t03_joined_count_includes_invited_members(
    client: TestClient, db_session: Session, logged_in
) -> None:
    created = _create_room(client)
    now = datetime.now()
    for user_id in ("u_demo2", "u_demo3"):
        db_session.add(
            Member(
                user_id=user_id,
                room_id=created["room_id"],
                is_organizer=False,
                joined_at=now,
            )
        )
    db_session.commit()

    res = client.get(f"/api/rooms/{created['room_id']}")

    assert res.status_code == 200
    body = res.json()
    assert body["joined_count"] == 3
    assert body["is_organizer"] is True


def test_t04_defaults_for_not_yet_answered(
    client: TestClient, logged_in
) -> None:
    created = _create_room(client)

    res = client.get(f"/api/rooms/{created['room_id']}")

    assert res.status_code == 200
    body = res.json()
    assert body["answered_count"] == 0
    assert body["my_answered"] is False
    assert body["selected_plan_id"] is None
    assert body["plans_ready"] is False


def test_t05_unauthenticated_detail_returns_401(client: TestClient) -> None:
    res = client.get("/api/rooms/r_dummy000000")

    assert res.status_code == 401
    body = res.json()
    assert body["code"] == "NOT_AUTHENTICATED"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_t06_nonexistent_room_returns_404(
    client: TestClient, logged_in
) -> None:
    res = client.get("/api/rooms/r_notexist000")

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "ROOM_NOT_FOUND"
    assert body["message"]


def test_t07_non_member_returns_404(client: TestClient, login_as) -> None:
    login_as("u_demo1")
    created = _create_room(client)

    login_as("u_other")
    res = client.get(f"/api/rooms/{created['room_id']}")

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "ROOM_NOT_FOUND"
    assert body["message"]


def test_t08_display_name_area_rejected(
    client: TestClient, logged_in
) -> None:
    """行き先はコードのみ受付。表示名（例「関東」）は 422。"""
    payload = {**valid_payload(), "area": "関東"}
    res = client.post("/api/rooms", json=payload)

    assert res.status_code == 422
    assert res.json()["detail"][0].get("loc") == ["body", "area"]


def test_t09_planning_phase_sets_plans_ready(
    client: TestClient, db_session: Session, logged_in
) -> None:
    created = _create_room(client)
    room = db_session.query(Room).filter_by(room_id=created["room_id"]).one()
    room.phase = "planning"
    db_session.commit()

    res = client.get(f"/api/rooms/{created['room_id']}")

    assert res.status_code == 200
    body = res.json()
    assert body["plans_ready"] is True
    assert body["phase"] == "planning"


def test_t10_anonymity_no_personal_keys(
    client: TestClient, db_session: Session, logged_in
) -> None:
    created = _create_room(client)
    now = datetime.now()
    for user_id in ("u_demo2", "u_demo3"):
        db_session.add(
            Member(
                user_id=user_id,
                room_id=created["room_id"],
                is_organizer=False,
                joined_at=now,
            )
        )
    db_session.commit()

    res = client.get(f"/api/rooms/{created['room_id']}")

    assert res.status_code == 200
    body = res.json()
    for key in ("members", "user_id", "joined_at", "constraint"):
        assert key not in body
    assert set(body.keys()) == {
        "room_id",
        "title",
        "date",
        "area",
        "area_name",
        "headcount",
        "joined_count",
        "answered_count",
        "is_organizer",
        "my_answered",
        "plans_ready",
        "selected_plan_id",
        "selected_timeline",
        "phase",
        "purpose",
        "invite_code",
        "invite_url",
    }


def _make_collecting_room(
    client: TestClient,
    db_session: Session,
    *,
    organizer: str = "u_tanaka",
    members: list[str],
    answered: list[str],
    phase: str = "collecting",
) -> str:
    """Create a room (organizer + extra members) with direct constraint setting.

    `answered` lists the member user_ids whose constraint column is set.
    """
    res = client.post(
        "/api/rooms",
        json={
            "date": (date.today() + timedelta(days=2)).isoformat(),
            "headcount": max(2, 1 + len(members)),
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
    db_session.add(org)

    now = datetime.now()
    extra_members = [uid for uid in members if uid != organizer]
    for uid in extra_members:
        db_session.add(
            Member(
                user_id=uid,
                room_id=room_id,
                is_organizer=False,
                joined_at=now,
            )
        )
    db_session.flush()

    if organizer in answered:
        org.constraint = dict(_CONSTRAINT)
        db_session.add(org)
    for uid in extra_members:
        if uid in answered:
            member = db_session.query(Member).filter_by(
                room_id=room_id, user_id=uid
            ).one()
            member.constraint = dict(_CONSTRAINT)
    db_session.commit()
    return room_id


def test_t01_confirm_returns_counts_and_confirmed_phase(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki", "u_sato"],
        answered=["u_tanaka", "u_suzuki"],
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 200
    body = res.json()
    assert body["phase"] == "confirmed"
    assert body["member_count"] == 3
    assert body["answered_count"] == 2
    assert body["unanswered_count"] == 1
    assert body["unanswered_count"] == body["member_count"] - body["answered_count"]
    assert db_session.query(Room).filter_by(room_id=room_id).one().phase == "confirmed"


def test_t05_confirm_no_answers_returns_not_enough(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client, db_session, organizer="u_tanaka", members=[], answered=[]
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "NOT_ENOUGH_ANSWERS"
    assert db_session.query(Room).filter_by(room_id=room_id).one().phase == "collecting"


def test_t06_confirm_again_returns_already_confirmed(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=[],
        answered=["u_tanaka"],
        phase="confirmed",
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 409
    body = res.json()
    assert body["code"] == "ALREADY_CONFIRMED"


def test_t08_confirm_by_non_organizer_returns_403(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki"],
        answered=["u_tanaka"],
    )
    login_as("u_suzuki")

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 403
    body = res.json()
    assert body["code"] == "NOT_ORGANIZER"


def test_t09_confirm_with_one_answer_succeeds(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki"],
        answered=["u_tanaka"],
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 200
    body = res.json()
    assert body["phase"] == "confirmed"
    assert body["answered_count"] == 1
    assert body["unanswered_count"] >= 1


def test_t10_confirm_and_join_rejected(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki", "u_sato"],
        answered=["u_tanaka"],
    )
    invite_token = (
        db_session.query(Room).filter_by(room_id=room_id).one().invite_token
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 200
    assert res.json()["member_count"] == 3

    login_as("u_other")
    join = client.post(
        f"/api/rooms/{room_id}/join",
        json={"invite_token": invite_token},
    )

    assert join.status_code == 409
    assert join.json()["code"] == "ROOM_CLOSED"
    assert db_session.query(Member).filter_by(room_id=room_id).count() == 3


def test_a01_confirm_response_has_no_members_key(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki", "u_sato"],
        answered=["u_tanaka", "u_suzuki", "u_sato"],
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 200
    body = res.json()
    assert "members" not in body
    assert set(body.keys()) == {"phase", "member_count", "answered_count", "unanswered_count"}


PURPOSE = {
    "places": ["熱海"],
    "activities": ["温泉"],
    "foods": ["海鮮"],
}


def test_p_t02_save_purpose_echoes_and_get_returns_it(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client, db_session, organizer="u_tanaka", members=[], answered=[]
    )

    res = client.put(f"/api/rooms/{room_id}/purpose", json=PURPOSE)

    assert res.status_code == 200
    body = res.json()
    assert body["places"] == ["熱海"]
    assert body["activities"] == ["温泉"]
    assert body["foods"] == ["海鮮"]

    detail = client.get(f"/api/rooms/{room_id}")
    assert detail.status_code == 200
    assert detail.json()["purpose"]["places"] == ["熱海"]
    assert detail.json()["purpose"]["activities"] == ["温泉"]
    assert detail.json()["purpose"]["foods"] == ["海鮮"]


def test_p_t03_empty_arrays_are_supported(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client, db_session, organizer="u_tanaka", members=[], answered=[]
    )

    res = client.put(
        f"/api/rooms/{room_id}/purpose",
        json={"places": [], "activities": [], "foods": []},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["places"] == []
    assert body["activities"] == []
    assert body["foods"] == []

    detail = client.get(f"/api/rooms/{room_id}")
    purpose = detail.json()["purpose"]
    assert purpose["places"] == []
    assert purpose["activities"] == []
    assert purpose["foods"] == []


def test_p_t04_get_room_returns_empty_purpose_without_members(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki"],
        answered=["u_tanaka"],
    )
    login_as("u_suzuki")

    res = client.get(f"/api/rooms/{room_id}")

    assert res.status_code == 200
    body = res.json()
    assert "members" not in body
    assert body["purpose"]["places"] == []
    assert body["purpose"]["activities"] == []
    assert body["purpose"]["foods"] == []


def _create_room_no_area(client: TestClient) -> str:
    payload = {**valid_payload()}
    payload.pop("area")
    res = client.post("/api/rooms", json=payload)
    assert res.status_code == 201
    return res.json()["room_id"]


def test_a_t01_room_create_without_area_returns_null(
    client: TestClient, logged_in
) -> None:
    room_id = _create_room_no_area(client)

    res = client.get(f"/api/rooms/{room_id}")

    assert res.status_code == 200
    body = res.json()
    assert body["area"] is None
    assert body["area_name"] is None


def test_a_t02_organizer_sets_area(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _create_room_no_area(client)

    res = client.put(f"/api/rooms/{room_id}/area", json={"area": "atami"})

    assert res.status_code == 200
    body = res.json()
    assert body["area"] == "atami"
    assert body["area_name"] == "熱海"
    assert db_session.query(Room).filter_by(room_id=room_id).one().area == "atami"


def test_a_t04_confirm_without_area_returns_area_not_set(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _create_room_no_area(client)

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "AREA_NOT_SET"
    assert db_session.query(Room).filter_by(room_id=room_id).one().phase == "collecting"


def test_a_t06_non_organizer_and_non_member_cannot_set_area(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client, db_session, organizer="u_tanaka", members=["u_suzuki"], answered=[]
    )

    login_as("u_suzuki")
    res = client.put(f"/api/rooms/{room_id}/area", json={"area": "atami"})

    assert res.status_code == 403
    assert res.json()["code"] == "NOT_ORGANIZER"

    login_as("u_other")
    res = client.put(f"/api/rooms/{room_id}/area", json={"area": "atami"})

    assert res.status_code == 404
    assert res.json()["code"] == "ROOM_NOT_FOUND"


def test_a_t07_area_editable_after_confirm_before_plan_selected(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=[],
        answered=["u_tanaka"],
        phase="confirmed",
    )

    res = client.put(f"/api/rooms/{room_id}/area", json={"area": "atami"})

    assert res.status_code == 200
    assert res.json()["area"] == "atami"


def test_a_t07b_area_locked_after_plan_selected(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=[],
        answered=["u_tanaka"],
        phase="selected",
    )

    res = client.put(f"/api/rooms/{room_id}/area", json={"area": "atami"})

    assert res.status_code == 409
    assert res.json()["code"] == "ALREADY_CONFIRMED"


def test_a_t08_area_display_name_rejected(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _create_room_no_area(client)

    res = client.put(f"/api/rooms/{room_id}/area", json={"area": "関東"})

    assert res.status_code == 422
    assert db_session.query(Room).filter_by(room_id=room_id).one().area is None


def test_p_t07_purpose_editable_after_confirm_before_plan_selected(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=[],
        answered=["u_tanaka"],
        phase="confirmed",
    )

    res = client.put(f"/api/rooms/{room_id}/purpose", json=PURPOSE)

    assert res.status_code == 200
    detail = client.get(f"/api/rooms/{room_id}")
    assert detail.json()["purpose"]["places"] == ["熱海"]
    assert detail.json()["purpose"]["activities"] == ["温泉"]
    assert detail.json()["purpose"]["foods"] == ["海鮮"]


def test_p_t07b_purpose_locked_after_plan_selected(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=[],
        answered=["u_tanaka"],
        phase="selected",
    )

    res = client.put(f"/api/rooms/{room_id}/purpose", json=PURPOSE)

    assert res.status_code == 409
    body = res.json()
    assert body["code"] == "ALREADY_CONFIRMED"


def test_p_t08_purpose_by_non_organizer_returns_403(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki"],
        answered=["u_tanaka"],
    )
    login_as("u_suzuki")

    res = client.put(f"/api/rooms/{room_id}/purpose", json=PURPOSE)

    assert res.status_code == 403
    body = res.json()
    assert body["code"] == "NOT_ORGANIZER"


def test_p_t09_purpose_by_non_member_returns_404(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client, db_session, organizer="u_tanaka", members=[], answered=[]
    )
    login_as("u_other")

    res = client.put(f"/api/rooms/{room_id}/purpose", json=PURPOSE)

    assert res.status_code == 404
    assert res.json()["code"] == "ROOM_NOT_FOUND"


def test_a02_get_room_has_no_members_key(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki", "u_sato"],
        answered=["u_tanaka"],
    )

    res = client.get(f"/api/rooms/{room_id}")

    assert res.status_code == 200
    assert "members" not in res.json()


# ---- GET /rooms/{room_id}/members（会員一覧。合意済みの匿名性緩和） ----


def test_m01_returns_display_names_ordered_by_join(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki", "u_sato"],
        answered=[],
    )

    res = client.get(f"/api/rooms/{room_id}/members")

    assert res.status_code == 200
    body = res.json()
    names = [m["display_name"] for m in body["members"]]
    assert len(names) == 3
    assert sorted(names) == sorted(["田中", "鈴木", "佐藤"])


def test_m02_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/rooms/r_dummy000000/members")

    assert res.status_code == 401
    assert res.json()["code"] == "NOT_AUTHENTICATED"


def test_m03_non_member_returns_404(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki"],
        answered=[],
    )
    login_as("u_other")

    res = client.get(f"/api/rooms/{room_id}/members")

    assert res.status_code == 404
    assert res.json()["code"] == "ROOM_NOT_FOUND"


def test_m04_members_response_has_no_constraint_data(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki"],
        answered=["u_tanaka", "u_suzuki"],
    )

    res = client.get(f"/api/rooms/{room_id}/members")

    assert res.status_code == 200
    body = res.json()
    for member in body["members"]:
        assert set(member.keys()) == {"display_name"}


# ---- R-BACK1: ハードコード定数化（挙動不変）----


def test_rback1_t01_get_room_phase_collecting(
    client: TestClient, db_session: Session, logged_in
) -> None:
    import app.core.phases as phases

    created = _create_room(client)
    res = client.get(f"/api/rooms/{created['room_id']}")
    assert res.status_code == 200
    assert res.json()["phase"] == phases.PHASE_COLLECTING


def test_rback1_t02_confirm_phase_confirmed(
    client: TestClient, db_session: Session, login_as
) -> None:
    import app.core.phases as phases

    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki"],
        answered=["u_tanaka", "u_suzuki"],
    )

    res = client.post(f"/api/rooms/{room_id}/confirm")

    assert res.status_code == 200
    assert res.json()["phase"] == phases.PHASE_CONFIRMED
    assert (
        db_session.query(Room).filter_by(room_id=room_id).one().phase
        == phases.PHASE_CONFIRMED
    )


def test_rback1_t06_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/rooms/r_dummy000000")
    assert res.status_code == 401
    body = res.json()
    assert body["code"] == "NOT_AUTHENTICATED"
    assert isinstance(body["message"], str) and body["message"] != ""


def test_rback1_t07_invalid_user_cookie_returns_401(client: TestClient) -> None:
    res = client.get("/api/rooms/r_dummy000000", cookies={"session_id": "u_bogus"})
    assert res.status_code == 401
    body = res.json()
    assert body["code"] == "NOT_AUTHENTICATED"


def test_rback1_t11_get_room_has_no_members_key(
    client: TestClient, db_session: Session, login_as
) -> None:
    login_as("u_tanaka")
    room_id = _make_collecting_room(
        client,
        db_session,
        organizer="u_tanaka",
        members=["u_suzuki", "u_sato"],
        answered=[],
    )

    res = client.get(f"/api/rooms/{room_id}")

    assert res.status_code == 200
    body = res.json()
    assert "members" not in body
    assert set(body.keys()) == {
        "room_id",
        "title",
        "date",
        "area",
        "area_name",
        "headcount",
        "joined_count",
        "answered_count",
        "is_organizer",
        "my_answered",
        "plans_ready",
        "selected_plan_id",
        "selected_timeline",
        "phase",
        "purpose",
        "invite_code",
        "invite_url",
    }