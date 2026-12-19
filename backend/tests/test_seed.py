from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.room import Room
from app.models.user import User
from app.services import auth_service, seed_service

EXPECTED_PHASES = {
    "rm_collect": "collecting",
    "rm_confirm": "confirmed",
    "rm_planning": "planning",
    "rm_selected": "selected",
    "rm_traveling": "traveling",
    "rm_done": "done",
}


def test_s01_seed_rooms_cover_all_phases(db_session: Session) -> None:
    seed_service.seed_rooms(db_session)

    rooms = db_session.query(Room).all()
    mapped = {r.room_id: r.phase for r in rooms}
    assert mapped == EXPECTED_PHASES


def test_s02_seed_rooms_are_idempotent(db_session: Session) -> None:
    seed_service.seed_rooms(db_session)
    seed_service.seed_rooms(db_session)

    assert db_session.query(Room).count() == 6
    assert db_session.query(Member).count() == sum(
        len(r["members"]) for r in seed_service.load_seed_rooms()
    )


def test_s03_selected_rooms_have_timeline(db_session: Session) -> None:
    seed_service.seed_rooms(db_session)

    for room_id in ("rm_selected", "rm_traveling", "rm_done"):
        room = db_session.query(Room).filter_by(room_id=room_id).one()
        assert room.selected_plan_id == "p_std"
        assert room.selected_timeline is not None
        assert len(room.selected_timeline) >= 2


def test_s04_traveling_room_has_virtual_clock(db_session: Session) -> None:
    seed_service.seed_rooms(db_session)

    room = db_session.query(Room).filter_by(room_id="rm_traveling").one()
    assert room.virtual_clock == 180


def test_s05_demo_accounts_and_rooms_reachable_via_api(
    client: TestClient, db_session: Session
) -> None:
    res_users = client.get("/api/auth/users")
    assert res_users.status_code == 200
    assert len(res_users.json()["users"]) == 8

    seed_service.seed_rooms(db_session)
    res = client.get("/api/rooms")
    assert res.status_code == 401  # unauthenticated


def test_s06_reconcile_re_adds_missing_members(db_session: Session) -> None:
    """A seed room that lost a member (stale DB) gets it back on reseed."""
    seed_service.seed_rooms(db_session)
    member = (
        db_session.query(Member)
        .filter_by(room_id="rm_traveling", user_id="u_suzuki")
        .one()
    )
    db_session.delete(member)
    db_session.commit()
    assert (
        db_session.query(Member)
        .filter_by(room_id="rm_traveling", user_id="u_suzuki")
        .first()
        is None
    )

    seed_service.seed_rooms(db_session)
    re_added = (
        db_session.query(Member)
        .filter_by(room_id="rm_traveling", user_id="u_suzuki")
        .one()
    )
    assert re_added is not None
    assert re_added.constraint is not None  # seed constraint restored


def test_s07_seed_users_fills_in_missing_accounts(db_session: Session) -> None:
    """On a non-empty users table, seed_users adds accounts that are missing."""
    auth_service.seed_users(db_session)
    tanaka = db_session.query(User).filter_by(user_id="u_tanaka").one()
    db_session.delete(tanaka)
    db_session.commit()
    assert db_session.query(User).filter_by(user_id="u_tanaka").first() is None

    auth_service.seed_users(db_session)
    assert db_session.query(User).filter_by(user_id="u_tanaka").one() is not None