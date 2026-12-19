"""make rooms.area nullable and correct existing invalid values

Revision ID: b404_rooms_area_nullable
Revises: b401_selected_timeline
Create Date: 2026-09-10

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b404_rooms_area_nullable"
down_revision: str | None = "b401_selected_timeline"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

VALID_AREAS = ("atami", "hakone", "kawagoe")


def upgrade() -> None:
    with op.batch_alter_table("rooms") as batch_op:
        batch_op.alter_column(
            "area",
            existing_type=sa.String(),
            nullable=True,
        )
    op.execute(
        f"UPDATE rooms SET area = NULL WHERE area IS NOT NULL AND area NOT IN "
        f"('" + "','".join(VALID_AREAS) + "')"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE rooms SET area = 'hakone' WHERE area IS NULL"
    )
    with op.batch_alter_table("rooms") as batch_op:
        batch_op.alter_column(
            "area",
            existing_type=sa.String(),
            nullable=False,
        )