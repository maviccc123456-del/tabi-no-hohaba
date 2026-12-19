import json
from pathlib import Path

from sqlalchemy.orm import Session

from app.models.user import User

_ACCOUNTS_PATH = Path(__file__).resolve().parents[2] / "data" / "accounts.json"


def load_accounts(db: Session) -> list[User]:
    """Read demo accounts from ``data/accounts.json`` and return User rows.

    The JSON file is the single source of truth for account data. Rows are
    returned without committing so callers control persistence.
    """
    with _ACCOUNTS_PATH.open(encoding="utf-8") as f:
        raw = json.load(f)
    rows: list[User] = []
    for item in raw:
        profile = item.get("profile") or {}
        rows.append(
            User(
                user_id=item["user_id"],
                display_name=item["display_name"],
                walk_limit_min=profile.get("walk_limit_min", 30),
                stairs_ok=profile.get("stairs_ok", True),
                toilet_frequent=profile.get("toilet_frequent", False),
                hearing_support=profile.get("hearing_support", False),
                break_every_min=profile.get("break_every_min", 90),
                tapped_parts=profile.get("tapped_parts", []),
                source=profile.get("source", "tap"),
            )
        )
    return rows


def list_demo_users_json() -> list[dict]:
    """Return the accounts (user_id + display_name) from ``accounts.json``.

    Used by ``GET /auth/users`` so the login screen is never hardcoded.
    """
    with _ACCOUNTS_PATH.open(encoding="utf-8") as f:
        raw = json.load(f)
    return [
        {"user_id": item["user_id"], "display_name": item["display_name"]}
        for item in raw
    ]


def seed_users(db: Session) -> None:
    """Insert any demo accounts from ``accounts.json`` that are not yet present.

    Runs on startup and after ``_mock/reset``. Only *adds* missing accounts so
    identity rows are never rebuilt; editing the JSON therefore reconciles a
    dev DB without wiping it.
    """
    existing = {
        user_id for (user_id,) in db.query(User.user_id).all()
    }
    added = False
    for user in load_accounts(db):
        if user.user_id not in existing:
            db.add(user)
            added = True
    if added:
        db.commit()


def get_user_by_id(db: Session, user_id: str) -> User | None:
    """Return the user matching `user_id`, or None when not found."""
    return db.query(User).filter(User.user_id == user_id).one_or_none()