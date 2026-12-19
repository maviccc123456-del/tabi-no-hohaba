"""add selected_plan_id column to rooms

Revision ID: b203_rooms_selected_plan
Revises: b202_members_constraint
Create Date: 2026-09-09

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b203_rooms_selected_plan"
down_revision: str | None = "b201_constraint_and_profile"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("rooms", sa.Column("selected_plan_id", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("rooms", "selected_plan_id")