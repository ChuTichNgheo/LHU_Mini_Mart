"""add allocation, orders, deliveries, payments and settlement tables

Revision ID: 0004_orders_payments_deliveries
Revises: 0003_catalog_inventory_promotions
Create Date: 2026-12-09 09:05:00+07:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004_orders_payments_deliveries"
down_revision: str | None = "0003_catalog_inventory_promotions"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "pickup_stations",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("campus_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("compartments", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("map_x", sa.Float(), nullable=False),
        sa.Column("map_y", sa.Float(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["zone_id"],
            ["delivery_zones.id"],
            name="fk_pickup_stations_zone_id_delivery_zones",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["campus_id"],
            ["campuses.id"],
            name="fk_pickup_stations_campus_id_campuses",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_pickup_stations"),
    )
    op.create_index("ix_pickup_stations_zone_id", "pickup_stations", ["zone_id"], unique=False)
    op.create_index("ix_pickup_stations_campus_id", "pickup_stations", ["campus_id"], unique=False)

    op.create_table(
        "delivery_slots",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("label", sa.String(length=60), nullable=False),
        sa.Column("order_cutoff_at", sa.String(length=5), nullable=False),
        sa.Column("collect_start_at", sa.String(length=5), nullable=False),
        sa.Column("pickup_start_at", sa.String(length=5), nullable=False),
        sa.Column("pickup_end_at", sa.String(length=5), nullable=False),
        sa.Column("reminder_at", sa.String(length=5), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", name="pk_delivery_slots"),
        sa.UniqueConstraint("code", name="uq_delivery_slots_code"),
    )
    op.create_index("ix_delivery_slots_code", "delivery_slots", ["code"], unique=True)

    op.create_table(
        "shippers",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("basket_capacity_units", sa.Integer(), nullable=False, server_default="30"),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_shippers_user_id_users", ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["zone_id"],
            ["delivery_zones.id"],
            name="fk_shippers_zone_id_delivery_zones",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_shippers"),
        sa.UniqueConstraint("user_id", name="uq_shippers_user_id"),
    )
    op.create_index("ix_shippers_zone_id", "shippers", ["zone_id"], unique=False)

    op.create_table(
        "allocation_snapshots",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("slot_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("service_date", sa.Date(), nullable=False),
        sa.Column("zone_config_json", sa.JSON(), nullable=False),
        sa.Column("station_config_json", sa.JSON(), nullable=False),
        sa.Column("shipper_assignment_json", sa.JSON(), nullable=False),
        sa.Column("fee_rules_json", sa.JSON(), nullable=False),
        sa.Column(
            "locked_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["delivery_slots.id"],
            name="fk_allocation_snapshots_slot_id_delivery_slots",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_allocation_snapshots"),
        sa.UniqueConstraint("slot_id", "service_date", name="uq_snapshot_slot_date"),
    )
    op.create_index(
        "ix_allocation_snapshots_slot_id", "allocation_snapshots", ["slot_id"], unique=False
    )
    op.create_index(
        "ix_allocation_snapshots_service_date",
        "allocation_snapshots",
        ["service_date"],
        unique=False,
    )

    op.create_table(
        "orders",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=False),
        sa.Column("short_code", sa.String(length=3), nullable=False),
        sa.Column("customer_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("delivery_mode", sa.String(length=16), nullable=False),
        sa.Column("campus_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("station_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("fallback_location_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("allow_fallback_drop", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("slot_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("service_date", sa.Date(), nullable=False),
        sa.Column("items_subtotal", sa.Integer(), nullable=False),
        sa.Column("discount_amount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("promotion_code", sa.String(length=32), nullable=True),
        sa.Column("shipping_fee", sa.Integer(), nullable=False),
        sa.Column("total_amount", sa.Integer(), nullable=False),
        sa.Column("payment_method", sa.String(length=20), nullable=False),
        sa.Column("payment_status", sa.String(length=20), nullable=False),
        sa.Column("order_status", sa.String(length=24), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["customer_id"], ["users.id"], name="fk_orders_customer_id_users", ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["campus_id"], ["campuses.id"], name="fk_orders_campus_id_campuses", ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["station_id"],
            ["pickup_stations.id"],
            name="fk_orders_station_id_pickup_stations",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["fallback_location_id"],
            ["pickup_locations.id"],
            name="fk_orders_fallback_location_id_pickup_locations",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["delivery_slots.id"],
            name="fk_orders_slot_id_delivery_slots",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_orders"),
        sa.UniqueConstraint("idempotency_key", name="uq_orders_idempotency_key"),
    )
    op.create_index("ix_orders_idempotency_key", "orders", ["idempotency_key"], unique=True)
    op.create_index("ix_orders_short_code", "orders", ["short_code"], unique=False)
    op.create_index("ix_orders_customer_id", "orders", ["customer_id"], unique=False)
    op.create_index("ix_orders_slot_id", "orders", ["slot_id"], unique=False)
    op.create_index("ix_orders_service_date", "orders", ["service_date"], unique=False)

    op.create_table(
        "vendor_orders",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("order_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("vendor_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("short_code", sa.String(length=3), nullable=False),
        sa.Column("package_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("subtotal", sa.Integer(), nullable=False),
        sa.Column("commission_rate_snapshot", sa.Float(), nullable=False),
        sa.Column("commission_amount", sa.Integer(), nullable=False),
        sa.Column("net_vendor_amount", sa.Integer(), nullable=False),
        sa.Column("payment_recipient_type", sa.String(length=16), nullable=False),
        sa.Column("confirm_mode", sa.String(length=20), nullable=True),
        sa.Column("confirmed_by", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("prep_status", sa.String(length=20), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["order_id"], ["orders.id"], name="fk_vendor_orders_order_id_orders", ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["vendor_id"],
            ["vendors.id"],
            name="fk_vendor_orders_vendor_id_vendors",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_vendor_orders"),
    )
    op.create_index("ix_vendor_orders_order_id", "vendor_orders", ["order_id"], unique=False)
    op.create_index("ix_vendor_orders_vendor_id", "vendor_orders", ["vendor_id"], unique=False)

    op.create_table(
        "order_items",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("vendor_order_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("product_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("product_name", sa.String(length=140), nullable=False),
        sa.Column("qty", sa.Integer(), nullable=False),
        sa.Column("unit_price", sa.Integer(), nullable=False),
        sa.Column("capacity_units_total", sa.Integer(), nullable=False),
        sa.Column("customer_note", sa.String(length=200), nullable=True),
        sa.Column("missing_qty", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("compensation_choice", sa.String(length=16), nullable=False),
        sa.ForeignKeyConstraint(
            ["vendor_order_id"],
            ["vendor_orders.id"],
            name="fk_order_items_vendor_order_id_vendor_orders",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name="fk_order_items_product_id_products",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_order_items"),
    )
    op.create_index("ix_order_items_vendor_order_id", "order_items", ["vendor_order_id"])

    op.create_table(
        "pickup_tickets",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("order_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("station_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("slot_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("compartment", sa.String(length=1), nullable=False),
        sa.Column("pickup_code", sa.String(length=4), nullable=False),
        sa.Column("verify_pin", sa.String(length=4), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("fallback_photo_url", sa.String(length=500), nullable=True),
        sa.Column("handed_over_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
            name="fk_pickup_tickets_order_id_orders",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["station_id"],
            ["pickup_stations.id"],
            name="fk_pickup_tickets_station_id_pickup_stations",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["delivery_slots.id"],
            name="fk_pickup_tickets_slot_id_delivery_slots",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_pickup_tickets"),
        sa.UniqueConstraint("order_id", name="uq_pickup_tickets_order_id"),
        sa.UniqueConstraint(
            "station_id", "slot_id", "pickup_code", name="uq_ticket_station_slot_code"
        ),
    )
    op.create_index("ix_pickup_tickets_station_id", "pickup_tickets", ["station_id"])
    op.create_index("ix_pickup_tickets_slot_id", "pickup_tickets", ["slot_id"])

    op.create_table(
        "delivery_tasks",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("slot_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipper_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("task_type", sa.String(length=24), nullable=False),
        sa.Column("vendor_order_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("verified_label_ok", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["delivery_slots.id"],
            name="fk_delivery_tasks_slot_id_delivery_slots",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["shipper_id"],
            ["shippers.id"],
            name="fk_delivery_tasks_shipper_id_shippers",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["vendor_order_id"],
            ["vendor_orders.id"],
            name="fk_delivery_tasks_vendor_order_id_vendor_orders",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_delivery_tasks"),
    )
    op.create_index("ix_delivery_tasks_slot_id", "delivery_tasks", ["slot_id"])
    op.create_index("ix_delivery_tasks_shipper_id", "delivery_tasks", ["shipper_id"])
    op.create_index("ix_delivery_tasks_vendor_order_id", "delivery_tasks", ["vendor_order_id"])

    op.create_table(
        "payments",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("order_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("provider", sa.String(length=24), nullable=False),
        sa.Column("external_tx_id", sa.String(length=128), nullable=True),
        sa.Column("transfer_content", sa.String(length=120), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("raw_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["order_id"], ["orders.id"], name="fk_payments_order_id_orders", ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_payments"),
        sa.UniqueConstraint("external_tx_id", name="uq_payments_external_tx_id"),
    )
    op.create_index("ix_payments_order_id", "payments", ["order_id"])
    op.create_index("ix_payments_external_tx_id", "payments", ["external_tx_id"], unique=True)
    op.create_index("ix_payments_transfer_content", "payments", ["transfer_content"])

    op.create_table(
        "settlement_batches",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("batch_code", sa.String(length=40), nullable=False),
        sa.Column("slot_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("service_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["delivery_slots.id"],
            name="fk_settlement_batches_slot_id_delivery_slots",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_settlement_batches"),
        sa.UniqueConstraint("batch_code", name="uq_settlement_batches_batch_code"),
        sa.UniqueConstraint("slot_id", "service_date", name="uq_settlement_slot_date"),
    )
    op.create_index("ix_settlement_batches_batch_code", "settlement_batches", ["batch_code"])

    op.create_table(
        "vendor_settlements",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("batch_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("vendor_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("gross_completed_amount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("commission_deducted", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("pending_dispute_amount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("net_payable_amount", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("payout_status", sa.String(length=20), nullable=False),
        sa.Column("payout_idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("payout_tx_ref", sa.String(length=128), nullable=True),
        sa.Column("approved_by", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["batch_id"],
            ["settlement_batches.id"],
            name="fk_vendor_settlements_batch_id_settlement_batches",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["vendor_id"],
            ["vendors.id"],
            name="fk_vendor_settlements_vendor_id_vendors",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_vendor_settlements"),
        sa.UniqueConstraint("batch_id", "vendor_id", name="uq_settlement_batch_vendor"),
        sa.UniqueConstraint(
            "payout_idempotency_key", name="uq_vendor_settlements_payout_idempotency_key"
        ),
    )
    op.create_index("ix_vendor_settlements_batch_id", "vendor_settlements", ["batch_id"])
    op.create_index("ix_vendor_settlements_vendor_id", "vendor_settlements", ["vendor_id"])


def downgrade() -> None:
    op.drop_index("ix_vendor_settlements_vendor_id", table_name="vendor_settlements")
    op.drop_index("ix_vendor_settlements_batch_id", table_name="vendor_settlements")
    op.drop_table("vendor_settlements")
    op.drop_index("ix_settlement_batches_batch_code", table_name="settlement_batches")
    op.drop_table("settlement_batches")
    op.drop_index("ix_payments_transfer_content", table_name="payments")
    op.drop_index("ix_payments_external_tx_id", table_name="payments")
    op.drop_index("ix_payments_order_id", table_name="payments")
    op.drop_table("payments")
    op.drop_index("ix_delivery_tasks_vendor_order_id", table_name="delivery_tasks")
    op.drop_index("ix_delivery_tasks_shipper_id", table_name="delivery_tasks")
    op.drop_index("ix_delivery_tasks_slot_id", table_name="delivery_tasks")
    op.drop_table("delivery_tasks")
    op.drop_index("ix_pickup_tickets_slot_id", table_name="pickup_tickets")
    op.drop_index("ix_pickup_tickets_station_id", table_name="pickup_tickets")
    op.drop_table("pickup_tickets")
    op.drop_index("ix_order_items_vendor_order_id", table_name="order_items")
    op.drop_table("order_items")
    op.drop_index("ix_vendor_orders_vendor_id", table_name="vendor_orders")
    op.drop_index("ix_vendor_orders_order_id", table_name="vendor_orders")
    op.drop_table("vendor_orders")
    op.drop_index("ix_orders_service_date", table_name="orders")
    op.drop_index("ix_orders_slot_id", table_name="orders")
    op.drop_index("ix_orders_customer_id", table_name="orders")
    op.drop_index("ix_orders_short_code", table_name="orders")
    op.drop_index("ix_orders_idempotency_key", table_name="orders")
    op.drop_table("orders")
    op.drop_index("ix_allocation_snapshots_service_date", table_name="allocation_snapshots")
    op.drop_index("ix_allocation_snapshots_slot_id", table_name="allocation_snapshots")
    op.drop_table("allocation_snapshots")
    op.drop_index("ix_shippers_zone_id", table_name="shippers")
    op.drop_table("shippers")
    op.drop_index("ix_delivery_slots_code", table_name="delivery_slots")
    op.drop_table("delivery_slots")
    op.drop_index("ix_pickup_stations_campus_id", table_name="pickup_stations")
    op.drop_index("ix_pickup_stations_zone_id", table_name="pickup_stations")
    op.drop_table("pickup_stations")
