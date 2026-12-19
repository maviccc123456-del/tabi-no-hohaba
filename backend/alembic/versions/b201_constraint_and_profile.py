"""add user profile columns

Revision ID: b201_constraint_and_profile
Revises: b104_member_unique
Create Date: 2026-09-09

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b201_constraint_and_profile"
down_revision: str | Sequence[str] | None = "b104_member_unique"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("walk_limit_min", sa.Integer(), nullable=False, server_default="30"))
    op.add_column("users", sa.Column("stairs_ok", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("users", sa.Column("toilet_frequent", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("users", sa.Column("hearing_support", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("users", sa.Column("break_every_min", sa.Integer(), nullable=False, server_default="90"))
    op.add_column("users", sa.Column("tapped_parts", sa.JSON(), nullable=False, server_default="[]"))
    op.add_column("users", sa.Column("source", sa.String(), nullable=False, server_default="tap"))
    op.add_column("users", sa.Column("trip_count", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("users", sa.Column("profile_updated_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    for col in (
        "profile_updated_at",
        "trip_count",
        "source",
        "tapped_parts",
        "break_every_min",
        "hearing_support",
        "toilet_frequent",
        "stairs_ok",
        "walk_limit_min",
    ):
        op.drop_column("users", col)