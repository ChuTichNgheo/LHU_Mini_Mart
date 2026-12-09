"""add users, delivery_zones, campuses, pickup_locations, and vendors tables

Revision ID: 0002_auth_campuses_vendors
Revises: 0001_init_audit_logs
Create Date: 2026-12-09 08:45:00+07:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_auth_campuses_vendors"
down_revision: str | None = "0001_init_audit_logs"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("google_sub", sa.String(length=128), nullable=True),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=True),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("member_code", sa.String(length=20), nullable=True),
        sa.Column("phone", sa.String(length=15), nullable=True),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("lhu_verified_status", sa.String(length=20), nullable=False),
        sa.Column("default_campus_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("default_location_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("failed_login_attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", name="pk_users"),
        sa.UniqueConstraint("email", name="uq_users_email"),
        sa.UniqueConstraint("google_sub", name="uq_users_google_sub"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_google_sub", "users", ["google_sub"], unique=True)
    op.create_index("ix_users_member_code", "users", ["member_code"], unique=False)

    op.create_table(
        "delivery_zones",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", name="pk_delivery_zones"),
        sa.UniqueConstraint("code", name="uq_delivery_zones_code"),
    )
    op.create_index("ix_delivery_zones_code", "delivery_zones", ["code"], unique=True)

    op.create_table(
        "campuses",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("short_code", sa.String(length=4), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=True),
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
            name="fk_campuses_zone_id_delivery_zones",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campuses"),
        sa.UniqueConstraint("short_code", name="uq_campuses_short_code"),
    )
    op.create_index("ix_campuses_short_code", "campuses", ["short_code"], unique=True)
    op.create_index("ix_campuses_zone_id", "campuses", ["zone_id"], unique=False)

    op.create_table(
        "pickup_locations",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("campus_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("building", sa.String(length=40), nullable=False),
        sa.Column("room_code", sa.String(length=20), nullable=False),
        sa.Column("location_type", sa.String(length=20), nullable=False),
        sa.Column("delivery_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("drop_spot_note", sa.String(length=200), nullable=True),
        sa.Column("blocked_time_windows", sa.JSON(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["campus_id"],
            ["campuses.id"],
            name="fk_pickup_locations_campus_id_campuses",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_pickup_locations"),
        sa.UniqueConstraint("campus_id", "building", "room_code", name="uq_pickup_location_room"),
    )
    op.create_index(
        "ix_pickup_locations_campus_id", "pickup_locations", ["campus_id"], unique=False
    )

    op.create_table(
        "vendors",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("owner_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("short_name", sa.String(length=32), nullable=False),
        sa.Column("vendor_type", sa.String(length=20), nullable=False),
        sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("confirmation_mode", sa.String(length=20), nullable=False),
        sa.Column("vendor_status", sa.String(length=20), nullable=False),
        sa.Column("total_portions_per_slot", sa.Integer(), nullable=False, server_default="50"),
        sa.Column("current_commission_rate", sa.Float(), nullable=False, server_default="0.05"),
        sa.Column("map_x", sa.Float(), nullable=False),
        sa.Column("map_y", sa.Float(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["owner_user_id"],
            ["users.id"],
            name="fk_vendors_owner_user_id_users",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["zone_id"],
            ["delivery_zones.id"],
            name="fk_vendors_zone_id_delivery_zones",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_vendors"),
    )
    op.create_index("ix_vendors_owner_user_id", "vendors", ["owner_user_id"], unique=False)
    op.create_index("ix_vendors_zone_id", "vendors", ["zone_id"], unique=False)

    op.create_table(
        "vendor_compliance",
        sa.Column("vendor_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("ekyc_status", sa.String(length=20), nullable=False),
        sa.Column("legal_entity_info", sa.String(length=300), nullable=True),
        sa.Column("food_safety_status", sa.String(length=20), nullable=False),
        sa.Column("contract_signed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("payout_bank_code", sa.String(length=32), nullable=True),
        sa.Column("payout_bank_account", sa.String(length=40), nullable=True),
        sa.Column("is_eligible", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["vendor_id"],
            ["vendors.id"],
            name="fk_vendor_compliance_vendor_id_vendors",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("vendor_id", name="pk_vendor_compliance"),
    )

    op.create_table(
        "vendor_commission_history",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("vendor_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("rate", sa.Float(), nullable=False),
        sa.Column(
            "effective_from",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("effective_to", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["vendor_id"],
            ["vendors.id"],
            name="fk_vendor_commission_history_vendor_id_vendors",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_vendor_commission_history"),
    )
    op.create_index(
        "ix_vendor_commission_history_vendor_id",
        "vendor_commission_history",
        ["vendor_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_vendor_commission_history_vendor_id", table_name="vendor_commission_history")
    op.drop_table("vendor_commission_history")
    op.drop_table("vendor_compliance")
    op.drop_index("ix_vendors_zone_id", table_name="vendors")
    op.drop_index("ix_vendors_owner_user_id", table_name="vendors")
    op.drop_table("vendors")
    op.drop_index("ix_pickup_locations_campus_id", table_name="pickup_locations")
    op.drop_table("pickup_locations")
    op.drop_index("ix_campuses_zone_id", table_name="campuses")
    op.drop_index("ix_campuses_short_code", table_name="campuses")
    op.drop_table("campuses")
    op.drop_index("ix_delivery_zones_code", table_name="delivery_zones")
    op.drop_table("delivery_zones")
    op.drop_index("ix_users_member_code", table_name="users")
    op.drop_index("ix_users_google_sub", table_name="users")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
