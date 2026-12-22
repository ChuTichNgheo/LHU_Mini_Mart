"""campus-first dispatch: vendor_campuses, shipper_campuses, map pinning & drop delivery_zones

Revision ID: 0008_campus_first_dispatch
Revises: 0007_student_shops_moderation
Create Date: 2026-12-20 17:00:00+07:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008_campus_first_dispatch"
down_revision: str | None = "0007_student_shops_moderation"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    is_sqlite = bind.dialect.name == "sqlite"

    # 1. Tạo bảng nối nhiều-nhiều vendor_campuses (khóa chính tổ hợp + index hai chiều)
    op.create_table(
        "vendor_campuses",
        sa.Column("vendor_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("campus_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["vendor_id"],
            ["vendors.id"],
            name="fk_vendor_campuses_vendor_id_vendors",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["campus_id"],
            ["campuses.id"],
            name="fk_vendor_campuses_campus_id_campuses",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("vendor_id", "campus_id", name="pk_vendor_campuses"),
    )
    op.create_index("ix_vendor_campuses_vendor_id", "vendor_campuses", ["vendor_id"], unique=False)
    op.create_index("ix_vendor_campuses_campus_id", "vendor_campuses", ["campus_id"], unique=False)

    # 2. Tạo bảng nối nhiều-nhiều shipper_campuses (khóa chính tổ hợp + index hai chiều)
    op.create_table(
        "shipper_campuses",
        sa.Column("shipper_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("campus_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["shipper_id"],
            ["shippers.id"],
            name="fk_shipper_campuses_shipper_id_shippers",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["campus_id"],
            ["campuses.id"],
            name="fk_shipper_campuses_campus_id_campuses",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("shipper_id", "campus_id", name="pk_shipper_campuses"),
    )
    op.create_index(
        "ix_shipper_campuses_shipper_id", "shipper_campuses", ["shipper_id"], unique=False
    )
    op.create_index(
        "ix_shipper_campuses_campus_id", "shipper_campuses", ["campus_id"], unique=False
    )

    # 3. Di trú dữ liệu an toàn từ zone_id sang vendor_campuses & shipper_campuses trước khi drop
    op.execute(
        sa.text(
            """
            INSERT INTO vendor_campuses (vendor_id, campus_id)
            SELECT DISTINCT v.id, c.id
            FROM vendors v
            JOIN campuses c
              ON c.zone_id = v.zone_id
              OR (v.vendor_type = 'LHU_INTERNAL' AND c.status = 'ACTIVE')
            WHERE v.zone_id IS NOT NULL OR v.vendor_type = 'LHU_INTERNAL'
            ON CONFLICT DO NOTHING
            """
        )
    )
    op.execute(
        sa.text(
            """
            INSERT INTO shipper_campuses (shipper_id, campus_id)
            SELECT DISTINCT s.id, c.id
            FROM shippers s
            JOIN campuses c ON c.zone_id = s.zone_id
            WHERE s.zone_id IS NOT NULL
            ON CONFLICT DO NOTHING
            """
        )
    )

    # 4. Chuẩn hóa tọa độ WGS84 nullable + thêm is_pinned + gỡ zone_id trên campuses,
    #    pickup_stations, vendors; gỡ zone_id trên shippers; chuyển allocation_snapshots.
    if is_sqlite:
        with op.batch_alter_table("campuses") as batch_op:
            batch_op.add_column(
                sa.Column("is_pinned", sa.Boolean(), nullable=False, server_default=sa.false())
            )
            batch_op.alter_column("map_x", existing_type=sa.Float(), nullable=True)
            batch_op.alter_column("map_y", existing_type=sa.Float(), nullable=True)
            batch_op.drop_index("ix_campuses_zone_id")
            batch_op.drop_constraint("fk_campuses_zone_id_delivery_zones", type_="foreignkey")
            batch_op.drop_column("zone_id")

        with op.batch_alter_table("pickup_stations") as batch_op:
            batch_op.add_column(
                sa.Column("is_pinned", sa.Boolean(), nullable=False, server_default=sa.false())
            )
            batch_op.alter_column("map_x", existing_type=sa.Float(), nullable=True)
            batch_op.alter_column("map_y", existing_type=sa.Float(), nullable=True)
            batch_op.drop_index("ix_pickup_stations_zone_id")
            batch_op.drop_constraint(
                "fk_pickup_stations_zone_id_delivery_zones", type_="foreignkey"
            )
            batch_op.drop_column("zone_id")

        with op.batch_alter_table("vendors") as batch_op:
            batch_op.add_column(
                sa.Column("is_pinned", sa.Boolean(), nullable=False, server_default=sa.false())
            )
            batch_op.alter_column("map_x", existing_type=sa.Float(), nullable=True)
            batch_op.alter_column("map_y", existing_type=sa.Float(), nullable=True)
            batch_op.drop_index("ix_vendors_zone_id")
            batch_op.drop_constraint("fk_vendors_zone_id_delivery_zones", type_="foreignkey")
            batch_op.drop_column("zone_id")

        with op.batch_alter_table("shippers") as batch_op:
            batch_op.drop_index("ix_shippers_zone_id")
            batch_op.drop_constraint("fk_shippers_zone_id_delivery_zones", type_="foreignkey")
            batch_op.drop_column("zone_id")

        op.add_column(
            "allocation_snapshots",
            sa.Column("campus_routes_json", sa.JSON(), nullable=False, server_default="{}"),
        )
        op.execute(
            sa.text("UPDATE allocation_snapshots SET campus_routes_json = zone_config_json")
        )
        with op.batch_alter_table("allocation_snapshots") as batch_op:
            batch_op.drop_column("zone_config_json")
    else:
        # PostgreSQL native DDL
        op.add_column(
            "campuses",
            sa.Column("is_pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
        op.alter_column("campuses", "map_x", existing_type=sa.Float(), nullable=True)
        op.alter_column("campuses", "map_y", existing_type=sa.Float(), nullable=True)
        op.drop_constraint("fk_campuses_zone_id_delivery_zones", "campuses", type_="foreignkey")
        op.drop_index("ix_campuses_zone_id", table_name="campuses")
        op.drop_column("campuses", "zone_id")

        op.add_column(
            "pickup_stations",
            sa.Column("is_pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
        op.alter_column("pickup_stations", "map_x", existing_type=sa.Float(), nullable=True)
        op.alter_column("pickup_stations", "map_y", existing_type=sa.Float(), nullable=True)
        op.drop_constraint(
            "fk_pickup_stations_zone_id_delivery_zones", "pickup_stations", type_="foreignkey"
        )
        op.drop_index("ix_pickup_stations_zone_id", table_name="pickup_stations")
        op.drop_column("pickup_stations", "zone_id")

        op.add_column(
            "vendors",
            sa.Column("is_pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
        op.alter_column("vendors", "map_x", existing_type=sa.Float(), nullable=True)
        op.alter_column("vendors", "map_y", existing_type=sa.Float(), nullable=True)
        op.drop_constraint("fk_vendors_zone_id_delivery_zones", "vendors", type_="foreignkey")
        op.drop_index("ix_vendors_zone_id", table_name="vendors")
        op.drop_column("vendors", "zone_id")

        op.drop_constraint("fk_shippers_zone_id_delivery_zones", "shippers", type_="foreignkey")
        op.drop_index("ix_shippers_zone_id", table_name="shippers")
        op.drop_column("shippers", "zone_id")

        op.add_column(
            "allocation_snapshots",
            sa.Column("campus_routes_json", sa.JSON(), nullable=False, server_default="{}"),
        )
        op.execute(
            sa.text("UPDATE allocation_snapshots SET campus_routes_json = zone_config_json")
        )
        op.drop_column("allocation_snapshots", "zone_config_json")

    # 5. Drop bảng delivery_zones sau khi đã gỡ toàn bộ khóa ngoại & di trú dữ liệu
    op.drop_index("ix_delivery_zones_code", table_name="delivery_zones")
    op.drop_table("delivery_zones")


def downgrade() -> None:
    bind = op.get_bind()
    is_sqlite = bind.dialect.name == "sqlite"

    # Khôi phục bảng delivery_zones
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

    if is_sqlite:
        op.add_column(
            "allocation_snapshots",
            sa.Column("zone_config_json", sa.JSON(), nullable=False, server_default="{}"),
        )
        op.execute(
            sa.text("UPDATE allocation_snapshots SET zone_config_json = campus_routes_json")
        )
        with op.batch_alter_table("allocation_snapshots") as batch_op:
            batch_op.drop_column("campus_routes_json")

        with op.batch_alter_table("shippers") as batch_op:
            batch_op.add_column(sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=True))
            batch_op.create_foreign_key(
                "fk_shippers_zone_id_delivery_zones",
                "delivery_zones",
                ["zone_id"],
                ["id"],
                ondelete="RESTRICT",
            )
            batch_op.create_index("ix_shippers_zone_id", ["zone_id"], unique=False)

        with op.batch_alter_table("vendors") as batch_op:
            batch_op.add_column(sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=True))
            batch_op.create_foreign_key(
                "fk_vendors_zone_id_delivery_zones",
                "delivery_zones",
                ["zone_id"],
                ["id"],
                ondelete="RESTRICT",
            )
            batch_op.create_index("ix_vendors_zone_id", ["zone_id"], unique=False)
            batch_op.drop_column("is_pinned")

        with op.batch_alter_table("pickup_stations") as batch_op:
            batch_op.add_column(sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=True))
            batch_op.create_foreign_key(
                "fk_pickup_stations_zone_id_delivery_zones",
                "delivery_zones",
                ["zone_id"],
                ["id"],
                ondelete="RESTRICT",
            )
            batch_op.create_index("ix_pickup_stations_zone_id", ["zone_id"], unique=False)
            batch_op.drop_column("is_pinned")

        with op.batch_alter_table("campuses") as batch_op:
            batch_op.add_column(sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=True))
            batch_op.create_foreign_key(
                "fk_campuses_zone_id_delivery_zones",
                "delivery_zones",
                ["zone_id"],
                ["id"],
                ondelete="SET NULL",
            )
            batch_op.create_index("ix_campuses_zone_id", ["zone_id"], unique=False)
            batch_op.drop_column("is_pinned")
    else:
        op.add_column(
            "allocation_snapshots",
            sa.Column("zone_config_json", sa.JSON(), nullable=False, server_default="{}"),
        )
        op.execute(
            sa.text("UPDATE allocation_snapshots SET zone_config_json = campus_routes_json")
        )
        op.drop_column("allocation_snapshots", "campus_routes_json")

        op.add_column("shippers", sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=True))
        op.create_foreign_key(
            "fk_shippers_zone_id_delivery_zones",
            "shippers",
            "delivery_zones",
            ["zone_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        op.create_index("ix_shippers_zone_id", "shippers", ["zone_id"], unique=False)

        op.add_column("vendors", sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=True))
        op.create_foreign_key(
            "fk_vendors_zone_id_delivery_zones",
            "vendors",
            "delivery_zones",
            ["zone_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        op.create_index("ix_vendors_zone_id", "vendors", ["zone_id"], unique=False)
        op.drop_column("vendors", "is_pinned")

        op.add_column(
            "pickup_stations", sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=True)
        )
        op.create_foreign_key(
            "fk_pickup_stations_zone_id_delivery_zones",
            "pickup_stations",
            "delivery_zones",
            ["zone_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        op.create_index("ix_pickup_stations_zone_id", "pickup_stations", ["zone_id"], unique=False)
        op.drop_column("pickup_stations", "is_pinned")

        op.add_column("campuses", sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=True))
        op.create_foreign_key(
            "fk_campuses_zone_id_delivery_zones",
            "campuses",
            "delivery_zones",
            ["zone_id"],
            ["id"],
            ondelete="SET NULL",
        )
        op.create_index("ix_campuses_zone_id", "campuses", ["zone_id"], unique=False)
        op.drop_column("campuses", "is_pinned")

    op.drop_index("ix_shipper_campuses_campus_id", table_name="shipper_campuses")
    op.drop_index("ix_shipper_campuses_shipper_id", table_name="shipper_campuses")
    op.drop_table("shipper_campuses")
    op.drop_index("ix_vendor_campuses_campus_id", table_name="vendor_campuses")
    op.drop_index("ix_vendor_campuses_vendor_id", table_name="vendor_campuses")
    op.drop_table("vendor_campuses")
