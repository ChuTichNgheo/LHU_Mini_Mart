"""add commercial seo columns, product_reviews, site_settings, webhook_logs

Revision ID: 0006_commercial_seo_reviews_ops
Revises: 0005_blog_ai_notifications
Create Date: 2026-12-09 20:05:00+07:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006_commercial_seo_reviews_ops"
down_revision: str | None = "0005_blog_ai_notifications"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Mở rộng bảng products cho SEO sâu, gallery, chip ghi chú & tổng hợp đánh giá
    op.add_column("products", sa.Column("slug", sa.String(length=160), nullable=True))
    op.add_column(
        "products",
        sa.Column("gallery_urls", sa.JSON(), nullable=False, server_default="[]"),
    )
    op.add_column("products", sa.Column("seo_title", sa.String(length=160), nullable=True))
    op.add_column("products", sa.Column("seo_description", sa.String(length=320), nullable=True))
    op.add_column(
        "products",
        sa.Column("quick_notes", sa.JSON(), nullable=False, server_default="[]"),
    )
    op.add_column(
        "products",
        sa.Column("tags", sa.JSON(), nullable=False, server_default="[]"),
    )
    op.add_column(
        "products",
        sa.Column("rating_avg", sa.Float(), nullable=False, server_default="0"),
    )
    op.add_column(
        "products",
        sa.Column("review_count", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "products",
        sa.Column("sold_today", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_index("ix_products_slug", "products", ["slug"], unique=True)

    # 2. Mở rộng bảng vendors cho trang quán đối tác SEO (/quan/[slug])
    op.add_column("vendors", sa.Column("slug", sa.String(length=140), nullable=True))
    op.add_column("vendors", sa.Column("cover_image_url", sa.String(length=500), nullable=True))
    op.add_column("vendors", sa.Column("story", sa.String(length=600), nullable=True))
    op.create_index("ix_vendors_slug", "vendors", ["slug"], unique=True)

    # 3. Mở rộng bảng orders cho hạn giữ suất VietQR 10 phút & SĐT liên hệ nhanh
    op.add_column(
        "orders",
        sa.Column("payment_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "orders",
        sa.Column("customer_phone_snapshot", sa.String(length=20), nullable=True),
    )
    op.create_index("ix_orders_payment_expires_at", "orders", ["payment_expires_at"], unique=False)

    # 4. Bảng product_reviews — Đánh giá thật xác thực mua hàng (AggregateRating SEO)
    op.create_table(
        "product_reviews",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("product_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("order_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("author_display_name", sa.String(length=80), nullable=False),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("comment", sa.String(length=600), nullable=True),
        sa.Column("photo_urls", sa.JSON(), nullable=False, server_default="[]"),
        sa.Column("is_verified_purchase", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="PUBLISHED"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("rating >= 1 AND rating <= 5", name="ck_product_reviews_rating_range"),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name="fk_product_reviews_product_id_products",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
            name="fk_product_reviews_order_id_orders",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_product_reviews_user_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_product_reviews"),
        sa.UniqueConstraint("order_id", "product_id", name="uq_review_order_product"),
    )
    op.create_index("ix_product_reviews_product_id", "product_reviews", ["product_id"])
    op.create_index("ix_product_reviews_order_id", "product_reviews", ["order_id"])
    op.create_index("ix_product_reviews_user_id", "product_reviews", ["user_id"])
    op.create_index("ix_product_reviews_status", "product_reviews", ["status"])

    # 5. Bảng site_settings — Cấu hình động & Feature Flags cho Admin Solo Founder
    op.create_table(
        "site_settings",
        sa.Column("key", sa.String(length=64), nullable=False),
        sa.Column("value_json", sa.JSON(), nullable=True),
        sa.Column("category", sa.String(length=32), nullable=False, server_default="GENERAL"),
        sa.Column("description", sa.String(length=240), nullable=True),
        sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("updated_by", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("key", name="pk_site_settings"),
    )
    op.create_index("ix_site_settings_category", "site_settings", ["category"])

    # 6. Bảng webhook_logs — Nhật ký Webhook thanh toán hỗ trợ tra cứu & replay
    op.create_table(
        "webhook_logs",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("external_tx_id", sa.String(length=128), nullable=True),
        sa.Column("headers_redacted", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("payload_json", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("signature_valid", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "process_status", sa.String(length=24), nullable=False, server_default="RECEIVED"
        ),
        sa.Column("error_detail", sa.String(length=500), nullable=True),
        sa.Column("replayed_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", name="pk_webhook_logs"),
    )
    op.create_index("ix_webhook_logs_provider", "webhook_logs", ["provider"])
    op.create_index("ix_webhook_logs_external_tx_id", "webhook_logs", ["external_tx_id"])
    op.create_index("ix_webhook_logs_process_status", "webhook_logs", ["process_status"])


def downgrade() -> None:
    op.drop_index("ix_webhook_logs_process_status", table_name="webhook_logs")
    op.drop_index("ix_webhook_logs_external_tx_id", table_name="webhook_logs")
    op.drop_index("ix_webhook_logs_provider", table_name="webhook_logs")
    op.drop_table("webhook_logs")

    op.drop_index("ix_site_settings_category", table_name="site_settings")
    op.drop_table("site_settings")

    op.drop_index("ix_product_reviews_status", table_name="product_reviews")
    op.drop_index("ix_product_reviews_user_id", table_name="product_reviews")
    op.drop_index("ix_product_reviews_order_id", table_name="product_reviews")
    op.drop_index("ix_product_reviews_product_id", table_name="product_reviews")
    op.drop_table("product_reviews")

    op.drop_index("ix_orders_payment_expires_at", table_name="orders")
    op.drop_column("orders", "customer_phone_snapshot")
    op.drop_column("orders", "payment_expires_at")

    op.drop_index("ix_vendors_slug", table_name="vendors")
    op.drop_column("vendors", "story")
    op.drop_column("vendors", "cover_image_url")
    op.drop_column("vendors", "slug")

    op.drop_index("ix_products_slug", table_name="products")
    op.drop_column("products", "sold_today")
    op.drop_column("products", "review_count")
    op.drop_column("products", "rating_avg")
    op.drop_column("products", "tags")
    op.drop_column("products", "quick_notes")
    op.drop_column("products", "seo_description")
    op.drop_column("products", "seo_title")
    op.drop_column("products", "gallery_urls")
    op.drop_column("products", "slug")
