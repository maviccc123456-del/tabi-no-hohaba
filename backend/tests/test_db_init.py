from pathlib import Path
from typing import Iterator

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, select, text
from sqlalchemy.exc import IntegrityError

from app.db.session import SessionLocal, engine
from app.models.user import User


@pytest.fixture(scope="session", autouse=True)
def _apply_migrations() -> Iterator[None]:
    """B-002 以外のマイグレーション（B-102 の rooms/members）も含めて head まで適用する。

    devspec §9 に従い、実 DB（app.db）に対して migration 適用と insert/select を検証する。
    """
    _BACKEND_DIR = Path(__file__).resolve().parents[1]
    cfg = Config(str(_BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(_BACKEND_DIR / "alembic"))
    command.upgrade(cfg, "head")
    yield


def test_users_table_exists_after_migration() -> None:
    """T-01 正常: users テーブルが実 DB に存在する"""
    assert inspect(engine).has_table("users") is True


def test_insert_and_select_user() -> None:
    """T-02 正常: User を1件 insert して select で取得できる"""
    db = SessionLocal()
    try:
        db.query(User).filter_by(user_id="u_tanaka").delete()
        db.commit()

        db.add(User(user_id="u_tanaka", display_name="田中"))
        db.commit()

        user = db.execute(
            select(User).where(User.user_id == "u_tanaka")
        ).scalar_one()
        assert user.user_id == "u_tanaka"
        assert user.display_name == "田中"
    finally:
        db.query(User).filter_by(user_id="u_tanaka").delete()
        db.commit()
        db.close()


def test_wal_mode_enabled() -> None:
    """T-03 正常: WAL モードが有効である"""
    with engine.connect() as conn:
        row = conn.execute(text("PRAGMA journal_mode")).fetchone()
    assert row is not None
    assert row[0] == "wal"


def test_health_reports_ok(client) -> None:
    """T-04 正常: /api/health が既存どおり動く"""
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_duplicate_user_id_raises_integrity_error() -> None:
    """T-05 異常: user_id の一意制約が IntegrityError を送出する"""
    db = SessionLocal()
    try:
        db.query(User).filter_by(user_id="u_dup").delete()
        db.commit()

        db.add(User(user_id="u_dup", display_name="重複"))
        db.commit()
    except IntegrityError:
        db.rollback()
        db.close()
        raise AssertionError("1件目の insert が一意制約で失敗した") from None

    try:
        db.add(User(user_id="u_dup", display_name="重複2"))
        db.commit()
        raise AssertionError("2件目の同一 user_id の commit が失敗していない")
    except IntegrityError:
        pass
    finally:
        db.rollback()
        db.query(User).filter_by(user_id="u_dup").delete()
        db.commit()
        db.close()


def test_migration_adds_only_users_table() -> None:
    """T-06 境界値: 業務テーブル集合が過不足なく一致する。

    B-102 が develop に統合済みのため rooms/members は存在し、F-301 の
    live_events も追加済み。期待集合は users/rooms/members/live_events の
    4つ（余計な業務テーブルが混入していないこと）を、集合一致で検証する。

    なお `alembic_version` は Alembic 自身がバージョン管理に使う内部テーブルで、
    どの Alembic 管理 DB にも必ず存在するため、比較対象から除外する。
    """
    framework_tables = {"alembic_version"}
    table_names = set(inspect(engine).get_table_names()) - framework_tables
    assert table_names == {"users", "rooms", "members", "live_events"}