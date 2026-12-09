"""add categories, products, inventory_items, slot_item_caps, promotions tables

Revision ID: 0003_catalog_inventory_promotions
Revises: 0002_auth_campuses_vendors
Create Date: 2026-12-09 08:55:00+07:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_catalog_inventory_promotions"
down_revision: str | None = "0002_auth_campuses_vendors"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "categories",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("slug", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("color_token", sa.String(length=32), nullable=False),
        sa.Column("icon_name", sa.String(length=40), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_core", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", name="pk_categories"),
        sa.UniqueConstraint("slug", name="uq_categories_slug"),
    )
    op.create_index("ix_categories_slug", "categories", ["slug"], unique=True)

    op.create_table(
        "products",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("vendor_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("category_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("source_type", sa.String(length=20), nullable=False),
        sa.Column("sku", sa.String(length=48), nullable=True),
        sa.Column("name", sa.String(length=140), nullable=False),
        sa.Column("description", sa.String(length=500), nullable=True),
        sa.Column("base_price", sa.Integer(), nullable=False),
        sa.Column("capacity_units", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("image_url", sa.String(length=500), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["vendor_id"],
            ["vendors.id"],
            name="fk_products_vendor_id_vendors",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["categories.id"],
            name="fk_products_category_id_categories",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_products"),
        sa.UniqueConstraint("sku", name="uq_products_sku"),
    )
    op.create_index("ix_products_vendor_id", "products", ["vendor_id"], unique=False)
    op.create_index("ix_products_category_id", "products", ["category_id"], unique=False)
    op.create_index("ix_products_source_type", "products", ["source_type"], unique=False)
    op.create_index("ix_products_sku", "products", ["sku"], unique=True)

    op.create_table(
        "inventory_items",
        sa.Column("product_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("sku", sa.String(length=48), nullable=False),
        sa.Column("stock_qty", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("held_qty", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expiry_date", sa.Date(), nullable=True),
        sa.Column("cost_price", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("stock_qty >= 0", name="ck_inventory_items_stock_qty_non_negative"),
        sa.CheckConstraint("held_qty >= 0", name="ck_inventory_items_held_qty_non_negative"),
        sa.CheckConstraint("held_qty <= stock_qty", name="ck_inventory_items_held_lte_stock"),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name="fk_inventory_items_product_id_products",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("product_id", name="pk_inventory_items"),
        sa.UniqueConstraint("sku", name="uq_inventory_items_sku"),
    )
    op.create_index("ix_inventory_items_sku", "inventory_items", ["sku"], unique=True)

    op.create_table(
        "slot_item_caps",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("slot_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("service_date", sa.Date(), nullable=False),
        sa.Column("vendor_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("product_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("max_portions", sa.Integer(), nullable=False),
        sa.Column("sold_portions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("held_portions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("max_portions >= 0", name="ck_slot_item_caps_max_portions_non_negative"),
        sa.CheckConstraint(
            "sold_portions >= 0", name="ck_slot_item_caps_sold_portions_non_negative"
        ),
        sa.CheckConstraint(
            "held_portions >= 0", name="ck_slot_item_caps_held_portions_non_negative"
        ),
        sa.CheckConstraint(
            "sold_portions + held_portions <= max_portions",
            name="ck_slot_item_caps_sold_plus_held_lte_max",
        ),
        sa.ForeignKeyConstraint(
            ["vendor_id"],
            ["vendors.id"],
            name="fk_slot_item_caps_vendor_id_vendors",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name="fk_slot_item_caps_product_id_products",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_slot_item_caps"),
        sa.UniqueConstraint("slot_id", "service_date", "product_id", name="uq_slot_date_product"),
    )
    op.create_index("ix_slot_item_caps_slot_id", "slot_item_caps", ["slot_id"], unique=False)
    op.create_index(
        "ix_slot_item_caps_service_date", "slot_item_caps", ["service_date"], unique=False
    )
    op.create_index("ix_slot_item_caps_vendor_id", "slot_item_caps", ["vendor_id"], unique=False)
    op.create_index("ix_slot_item_caps_product_id", "slot_item_caps", ["product_id"], unique=False)

    op.create_table(
        "promotions",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("discount_type", sa.String(length=20), nullable=False),
        sa.Column("discount_value", sa.Integer(), nullable=False),
        sa.Column("max_discount_vnd", sa.Integer(), nullable=True),
        sa.Column("min_order_vnd", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("scope", sa.String(length=20), nullable=False),
        sa.Column("target_category_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("target_product_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("require_lhu_verified", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("usage_limit_total", sa.Integer(), nullable=True),
        sa.Column("usage_limit_per_user", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("used_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["target_category_id"],
            ["categories.id"],
            name="fk_promotions_target_category_id_categories",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["target_product_id"],
            ["products.id"],
            name="fk_promotions_target_product_id_products",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_promotions"),
        sa.UniqueConstraint("code", name="uq_promotions_code"),
    )
    op.create_index("ix_promotions_code", "promotions", ["code"], unique=True)

    op.create_table(
        "promotion_redemptions",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("promotion_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("order_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("discount_vnd", sa.Integer(), nullable=False),
        sa.Column(
            "redeemed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["promotion_id"],
            ["promotions.id"],
            name="fk_promotion_redemptions_promotion_id_promotions",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_promotion_redemptions_user_id_users",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_promotion_redemptions"),
    )
    op.create_index(
        "ix_promotion_redemptions_promotion_id",
        "promotion_redemptions",
        ["promotion_id"],
        unique=False,
    )
    op.create_index(
        "ix_promotion_redemptions_user_id",
        "promotion_redemptions",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_promotion_redemptions_user_id", table_name="promotion_redemptions")
    op.drop_index("ix_promotion_redemptions_promotion_id", table_name="promotion_redemptions")
    op.drop_table("promotion_redemptions")
    op.drop_index("ix_promotions_code", table_name="promotions")
    op.drop_table("promotions")
    op.drop_index("ix_slot_item_caps_product_id", table_name="slot_item_caps")
    op.drop_index("ix_slot_item_caps_vendor_id", table_name="slot_item_caps")
    op.drop_index("ix_slot_item_caps_service_date", table_name="slot_item_caps")
    op.drop_index("ix_slot_item_caps_slot_id", table_name="slot_item_caps")
    op.drop_table("slot_item_caps")
    op.drop_index("ix_inventory_items_sku", table_name="inventory_items")
    op.drop_table("inventory_items")
    op.drop_index("ix_products_sku", table_name="products")
    op.drop_index("ix_products_source_type", table_name="products")
    op.drop_index("ix_products_category_id", table_name="products")
    op.drop_index("ix_products_vendor_id", table_name="products")
    op.drop_table("products")
    op.drop_index("ix_categories_slug", table_name="categories")
    op.drop_table("categories")
