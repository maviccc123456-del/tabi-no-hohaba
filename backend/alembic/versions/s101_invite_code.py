"""add invite_code to rooms

Revision ID: s101_invite_code
Revises: b205_rooms_purpose
Create Date: 2026-09-10

"""
import random
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "s101_invite_code"
down_revision: str | None = "b205_rooms_purpose"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # startup の Base.metadata.create_all と alembic の二本立てのため、rooms に
    # invite_code が既に存在しうる。add_column は列の実在を確認してから行う
    # （冪等化。review F-106 Major#1 対応）。
    columns = {c["name"] for c in inspector.get_columns("rooms")}
    has_column = "invite_code" in columns

    if not has_column:
        # SQLite supports ADD COLUMN directly; existing rows get backfilled next.
        op.add_column("rooms", sa.Column("invite_code", sa.String(), nullable=True))

    # 既存行（NULL のもののみ）へユニークな6桁コードを振る。
    rows = bind.execute(
        sa.text("SELECT id FROM rooms WHERE invite_code IS NULL")
    ).fetchall()
    used: set[str] = set()
    for (row_id,) in rows:
        while True:
            code = f"{random.randrange(10**6):06d}"
            if code not in used:
                used.add(code)
                break
        bind.execute(
            sa.text("UPDATE rooms SET invite_code = :code WHERE id = :id"),
            {"code": code, "id": row_id},
        )

    # NOT NULL 化と unique 制約を付ける。create_all 由来のDBでは既に付いている
    # ため、実在を確認して必要な場合のみ batch 再作成する（冪等化）。
    has_unique = any(
        "invite_code" in (u.get("column_names") or [])
        for u in inspector.get_unique_constraints("rooms")
    )
    if not has_column or not has_unique:
        # Batch mode copies the table so NOT NULL + a unique constraint can be applied.
        with op.batch_alter_table("rooms", recreate="always") as batch_op:
            if not has_column:
                batch_op.alter_column("invite_code", nullable=False)
            if not has_unique:
                batch_op.create_unique_constraint(
                    "uq_rooms_invite_code", ["invite_code"]
                )


def downgrade() -> None:
    with op.batch_alter_table("rooms", recreate="always") as batch_op:
        batch_op.drop_constraint("uq_rooms_invite_code")
        batch_op.drop_column("invite_code")