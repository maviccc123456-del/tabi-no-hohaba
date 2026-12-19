from datetime import date, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.member import Member
from app.models.user import User


def valid_payload(days: int = 1) -> dict:
    """Build a valid room payload with date `days` away from today."""
    return {
        "date": (date.today() + timedelta(days=days)).isoformat(),
        "headcount": 4,
        "budget_per_person": 20000,
        "area": "hakone",
    }


def login(client: TestClient, user_id: str = "u_tanaka") -> None:
    """Log in as a demo user and leave the session cookie on `client`."""
    client.post("/api/auth/login", json={"user_id": user_id})


def test_t01_login_sets_session_cookie(client: TestClient) -> None:
    res = client.post("/api/auth/login", json={"user_id": "u_tanaka"})

    assert res.status_code == 200
    body = res.json()
    assert body["user_id"] == "u_tanaka"
    assert body["display_name"] == "田中"
    assert res.cookies.get("session_id") == "u_tanaka"


def test_t02_session_restored_after_login(client: TestClient) -> None:
    login(client, "u_tanaka")

    res = client.get("/api/auth/session")

    assert res.status_code == 200
    assert res.json() == {
        "authenticated": True,
        "user_id": "u_tanaka",
        "display_name": "田中",
        "has_profile": False,
    }
    assert "constraint" not in res.json()
    assert "profile" not in res.json()


def test_t03_rooms_accepted_with_real_auth(
    client: TestClient, db_session: Session
) -> None:
    login(client, "u_tanaka")

    res = client.post("/api/rooms", json=valid_payload())

    assert res.status_code == 201
    members = db_session.query(Member).all()
    assert len(members) == 1
    assert members[0].user_id == "u_tanaka"


def test_t04_logout_deletes_session_cookie(client: TestClient) -> None:
    login(client, "u_tanaka")

    res = client.post("/api/auth/logout")

    assert res.status_code == 200
    assert res.json() == {"ok": True}
    assert res.cookies.get("session_id") is None


def test_t05_session_unauthenticated_after_logout(client: TestClient) -> None:
    login(client, "u_tanaka")
    client.post("/api/auth/logout")

    res = client.get("/api/auth/session")

    assert res.status_code == 200
    body = res.json()
    assert body["authenticated"] is False
    assert body["user_id"] is None
    assert body["display_name"] is None


def test_t06_login_unknown_user_returns_404(client: TestClient) -> None:
    res = client.post("/api/auth/login", json={"user_id": "u_unknown"})

    assert res.status_code == 404
    body = res.json()
    assert body["code"] == "USER_NOT_FOUND"
    assert body["message"]
    assert res.cookies.get("session_id") is None


def test_t07_session_unauthenticated_without_cookie(client: TestClient) -> None:
    res = client.get("/api/auth/session")

    assert res.status_code == 200
    body = res.json()
    assert body["authenticated"] is False
    assert body["user_id"] is None


def test_t08_rooms_with_unknown_cookie_returns_401(client: TestClient) -> None:
    client.cookies.set("session_id", "u_ghost")

    res = client.post("/api/rooms", json=valid_payload())

    assert res.status_code == 401
    assert res.json()["code"]


def test_t09_demo_accounts_seeded(db_session: Session) -> None:
    users = db_session.query(User).order_by(User.user_id).all()
    ids = {u.user_id for u in users}
    assert ids == {
        "u_tanaka",
        "u_suzuki",
        "u_sato",
        "u_yamada",
        "u_nakamura",
        "u_ito",
        "u_kobayashi",
        "u_watanabe",
    }
    pairs = {(u.user_id, u.display_name) for u in users}
    assert pairs & {
        ("u_tanaka", "田中"),
        ("u_suzuki", "鈴木"),
        ("u_sato", "佐藤"),
    } == {("u_tanaka", "田中"), ("u_suzuki", "鈴木"), ("u_sato", "佐藤")}


def test_t10_list_users_returns_all_demo_accounts(client: TestClient) -> None:
    res = client.get("/api/auth/users")

    assert res.status_code == 200
    body = res.json()
    ids = {u["user_id"] for u in body["users"]}
    assert "u_tanaka" in ids
    assert "u_watanabe" in ids
    tanaka = next(u for u in body["users"] if u["user_id"] == "u_tanaka")
    assert tanaka["display_name"] == "田中"


def test_t10_login_invalid_payload_returns_422(client: TestClient) -> None:
    for payload in [{"user_id": ""}, {}]:
        res = client.post("/api/auth/login", json=payload)
        assert res.status_code == 422
        assert client.cookies.get("session_id") is None