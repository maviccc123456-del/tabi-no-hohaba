"""add purpose columns to rooms

Revision ID: b205_rooms_purpose
Revises: b302_live_events
Create Date: 2026-09-09

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b205_rooms_purpose"
down_revision: str | None = "b302_live_events"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("rooms", sa.Column("purpose_places", sa.String(), nullable=True))
    op.add_column("rooms", sa.Column("purpose_activities", sa.String(), nullable=True))
    op.add_column("rooms", sa.Column("purpose_foods", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("rooms", "purpose_foods")
    op.drop_column("rooms", "purpose_activities")
    op.drop_column("rooms", "purpose_places")