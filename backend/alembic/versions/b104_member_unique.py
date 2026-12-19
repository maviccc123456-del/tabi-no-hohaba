"""ensure one membership per user and room

Revision ID: b104_member_unique
Revises: b202_members_constraint
Create Date: 2026-09-09
"""

from collections.abc import Sequence

from alembic import op

revision: str = "b104_member_unique"
down_revision: str | None = "b202_members_constraint"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("members") as batch_op:
        batch_op.create_unique_constraint(
            "uq_members_room_user", ["room_id", "user_id"]
        )


def downgrade() -> None:
    with op.batch_alter_table("members") as batch_op:
        batch_op.drop_constraint("uq_members_room_user", type_="unique")
