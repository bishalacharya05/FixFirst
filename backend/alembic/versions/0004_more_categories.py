"""more report categories: drainage, waterlogging, footpath, electric wire, traffic signal, fallen tree

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-23
"""
from collections.abc import Sequence

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD = ("pothole", "streetlight", "water_leak", "garbage", "other")
NEW = ("drainage", "waterlogging", "footpath", "electric_wire", "traffic_signal", "fallen_tree")


def _check(values: tuple[str, ...]) -> None:
    op.drop_constraint("report_category", "reports", type_="check")
    op.create_check_constraint("report_category", "reports", "category IN (" + ", ".join(f"'{v}'" for v in values) + ")")


def upgrade() -> None:
    _check(OLD[:-1] + NEW + OLD[-1:])


def downgrade() -> None:
    # Reports in a removed category become "other" so the old constraint can be restored.
    op.execute("UPDATE reports SET category = 'other' WHERE category IN (" + ", ".join(f"'{v}'" for v in NEW) + ")")
    _check(OLD)
