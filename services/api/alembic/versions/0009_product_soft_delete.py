"""add products.deleted_at for safe soft delete preserving order history

Revision ID: 0009_product_soft_delete
Revises: 0008_campus_first_dispatch
Create Date: 2026-12-22 22:30:00+07:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009_product_soft_delete"
down_revision: str | None = "0008_campus_first_dispatch"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_products_deleted_at", "products", ["deleted_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_products_deleted_at", table_name="products")
    op.drop_column("products", "deleted_at")
