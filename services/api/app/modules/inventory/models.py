"""ORM Models cho tồn kho SKU Kho LHU & giới hạn suất quán theo đợt."""

from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import (
    CheckConstraint,
    Date,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class InventoryItem(TimestampMixin, Base):
    """Bảng inventory_items — Tồn kho SKU cho hàng bán lẻ tự nhập Kho LHU."""

    __tablename__ = "inventory_items"
    __table_args__ = (
        CheckConstraint("stock_qty >= 0", name="stock_qty_non_negative"),
        CheckConstraint("held_qty >= 0", name="held_qty_non_negative"),
        CheckConstraint("held_qty <= stock_qty", name="held_lte_stock"),
    )

    product_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("products.id", ondelete="CASCADE"),
        primary_key=True,
    )
    sku: Mapped[str] = mapped_column(String(48), unique=True, index=True, nullable=False)
    stock_qty: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    held_qty: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    cost_price: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class SlotItemCap(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng slot_item_caps — Giới hạn suất món ăn của quán đối tác theo từng đợt & ngày."""

    __tablename__ = "slot_item_caps"
    __table_args__ = (
        UniqueConstraint("slot_id", "service_date", "product_id", name="uq_slot_date_product"),
        CheckConstraint("max_portions >= 0", name="max_portions_non_negative"),
        CheckConstraint("sold_portions >= 0", name="sold_portions_non_negative"),
        CheckConstraint("held_portions >= 0", name="held_portions_non_negative"),
        CheckConstraint(
            "sold_portions + held_portions <= max_portions",
            name="sold_plus_held_lte_max",
        ),
    )

    slot_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False, index=True)
    service_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    vendor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    max_portions: Mapped[int] = mapped_column(Integer, nullable=False)
    sold_portions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    held_portions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
