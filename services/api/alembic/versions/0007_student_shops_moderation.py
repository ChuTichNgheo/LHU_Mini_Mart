"""add student_shop approval, product moderation & campus meetup fulfillment columns

Revision ID: 0007_student_shops_moderation
Revises: 0006_commercial_seo_reviews_ops
Create Date: 2026-12-09 21:05:00+07:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007_student_shops_moderation"
down_revision: str | None = "0006_commercial_seo_reviews_ops"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Mở rộng bảng vendors cho hồ sơ Shop Sinh viên LHU (STUDENT_SHOP)
    op.add_column("vendors", sa.Column("student_faculty", sa.String(length=100), nullable=True))
    op.add_column(
        "vendors", sa.Column("student_card_photo_url", sa.String(length=500), nullable=True)
    )
    op.add_column(
        "vendors",
        sa.Column(
            "approval_status", sa.String(length=20), nullable=False, server_default="APPROVED"
        ),
    )
    op.add_column("vendors", sa.Column("approval_note", sa.String(length=300), nullable=True))
    op.add_column(
        "vendors",
        sa.Column(
            "supported_fulfillment",
            sa.JSON(),
            nullable=False,
            server_default='["STATION_BATCH"]',
        ),
    )
    op.create_index("ix_vendors_approval_status", "vendors", ["approval_status"])

    # 2. Mở rộng bảng products cho kiểm duyệt từng sản phẩm & nguồn gốc hàng SV
    op.add_column(
        "products",
        sa.Column(
            "moderation_status", sa.String(length=20), nullable=False, server_default="APPROVED"
        ),
    )
    op.add_column("products", sa.Column("moderation_note", sa.String(length=300), nullable=True))
    op.add_column(
        "products",
        sa.Column("origin_type", sa.String(length=24), nullable=False, server_default="STANDARD"),
    )
    op.add_column("products", sa.Column("stock_qty_simple", sa.Integer(), nullable=True))
    op.create_index("ix_products_moderation_status", "products", ["moderation_status"])

    # 3. Mở rộng bảng vendor_orders cho xác nhận 2 chiều CAMPUS_MEETUP (0đ ship)
    op.add_column(
        "vendor_orders",
        sa.Column(
            "fulfillment_mode", sa.String(length=24), nullable=False, server_default="STATION_BATCH"
        ),
    )
    op.add_column(
        "vendor_orders",
        sa.Column("seller_handed_over_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "vendor_orders",
        sa.Column("buyer_confirmed_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("vendor_orders", "buyer_confirmed_at")
    op.drop_column("vendor_orders", "seller_handed_over_at")
    op.drop_column("vendor_orders", "fulfillment_mode")

    op.drop_index("ix_products_moderation_status", table_name="products")
    op.drop_column("products", "stock_qty_simple")
    op.drop_column("products", "origin_type")
    op.drop_column("products", "moderation_note")
    op.drop_column("products", "moderation_status")

    op.drop_index("ix_vendors_approval_status", table_name="vendors")
    op.drop_column("vendors", "supported_fulfillment")
    op.drop_column("vendors", "approval_note")
    op.drop_column("vendors", "approval_status")
    op.drop_column("vendors", "student_card_photo_url")
    op.drop_column("vendors", "student_faculty")
