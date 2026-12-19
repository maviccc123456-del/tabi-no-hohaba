"""add persisted live events

Revision ID: b302_live_events
Revises: b203_rooms_selected_plan, b301_mock_state
Create Date: 2026-09-09
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b302_live_events"
down_revision: tuple[str, str] = (
    "b203_rooms_selected_plan",
    "b301_mock_state",
)
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "live_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("room_id", sa.String(), nullable=False),
        sa.Column("type", sa.String(), nullable=False),
        sa.Column("message", sa.String(), nullable=False),
        sa.Column("action", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["room_id"], ["rooms.room_id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_live_events_room_id",
        "live_events",
        ["room_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_live_events_room_id", table_name="live_events")
    op.drop_table("live_events")
