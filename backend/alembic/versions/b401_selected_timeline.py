"""add selected_timeline column to rooms

Revision ID: b401_selected_timeline
Revises: b302_live_events
Create Date: 2026-09-10

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b401_selected_timeline"
down_revision: str | None = "s101_invite_code"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("rooms", sa.Column("selected_timeline", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("rooms", "selected_timeline")