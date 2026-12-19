"""add virtual_clock and cumulative_steps for console

Revision ID: b301_mock_state
Revises: b202_members_constraint
Create Date: 2026-09-09

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b301_mock_state"
down_revision: str | None = "b202_members_constraint"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "rooms",
        sa.Column("virtual_clock", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "members",
        sa.Column(
            "cumulative_steps",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
    )


def downgrade() -> None:
    op.drop_column("members", "cumulative_steps")
    op.drop_column("rooms", "virtual_clock")