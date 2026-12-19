"""add constraint column to members

Revision ID: b202_members_constraint
Revises: 10862dd039a4
Create Date: 2026-09-09

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b202_members_constraint"
down_revision: str | None = "10862dd039a4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("members", sa.Column("constraint", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("members", "constraint")