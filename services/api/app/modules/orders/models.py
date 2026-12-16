"""ORM Models cho Đơn hàng đa nguồn (orders -> vendor_orders -> order_items)."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class DeliveryMode(StrEnum):
    BATCH = "BATCH"
    EXPRESS = "EXPRESS"
    CAMPUS_MEETUP = "CAMPUS_MEETUP"


class PaymentMethod(StrEnum):
    VIETQR_SEPAY = "VIETQR_SEPAY"
    COD = "COD"


class PaymentStatus(StrEnum):
    PENDING = "PENDING"
    PAID = "PAID"
    EXPIRED = "EXPIRED"
    REFUNDED = "REFUNDED"


class OrderStatus(StrEnum):
    PENDING_PAYMENT = "PENDING_PAYMENT"
    CONFIRMED = "CONFIRMED"
    PREPARING = "PREPARING"
    COLLECTING = "COLLECTING"
    AT_STATION = "AT_STATION"
    COMPLETED = "COMPLETED"
    FALLBACK_DROPPED = "FALLBACK_DROPPED"
    CANCELLED = "CANCELLED"


class VendorPrepStatus(StrEnum):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    READY = "READY"
    SHORTAGE = "SHORTAGE"
    CANCELLED = "CANCELLED"


class CompensationChoice(StrEnum):
    REFUND = "REFUND"
    VOUCHER = "VOUCHER"
    REPLACE = "REPLACE"
    NONE = "NONE"


class PaymentRecipientType(StrEnum):
    PLATFORM = "PLATFORM"
    VENDOR = "VENDOR"


class Order(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng orders — Đơn hàng tổng của khách hàng (có idempotency_key chống double-submit)."""

    __tablename__ = "orders"

    idempotency_key: Mapped[str] = mapped_column(
        String(128), unique=True, index=True, nullable=False
    )
    short_code: Mapped[str] = mapped_column(String(3), index=True, nullable=False)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    delivery_mode: Mapped[str] = mapped_column(String(16), nullable=False)
    campus_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("campuses.id", ondelete="RESTRICT"),
        nullable=False,
    )
    station_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("pickup_stations.id", ondelete="SET NULL"),
        nullable=True,
    )
    fallback_location_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("pickup_locations.id", ondelete="SET NULL"),
        nullable=True,
    )
    allow_fallback_drop: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    slot_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("delivery_slots.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    service_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    items_subtotal: Mapped[int] = mapped_column(Integer, nullable=False)
    discount_amount: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    promotion_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    shipping_fee: Mapped[int] = mapped_column(Integer, nullable=False)
    total_amount: Mapped[int] = mapped_column(Integer, nullable=False)
    payment_method: Mapped[str] = mapped_column(String(20), nullable=False)
    payment_status: Mapped[str] = mapped_column(
        String(20), default=PaymentStatus.PENDING.value, nullable=False
    )
    order_status: Mapped[str] = mapped_column(
        String(24), default=OrderStatus.PENDING_PAYMENT.value, nullable=False
    )
    payment_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    customer_phone_snapshot: Mapped[str | None] = mapped_column(String(20), nullable=True)


class VendorOrder(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng vendor_orders — Đơn tách riêng theo từng quán đối tác hoặc Kho LHU."""

    __tablename__ = "vendor_orders"

    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    vendor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendors.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    short_code: Mapped[str] = mapped_column(String(3), nullable=False)
    package_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    subtotal: Mapped[int] = mapped_column(Integer, nullable=False)
    commission_rate_snapshot: Mapped[float] = mapped_column(Float, nullable=False)
    commission_amount: Mapped[int] = mapped_column(Integer, nullable=False)
    net_vendor_amount: Mapped[int] = mapped_column(Integer, nullable=False)
    payment_recipient_type: Mapped[str] = mapped_column(
        String(16), default=PaymentRecipientType.PLATFORM.value, nullable=False
    )
    confirm_mode: Mapped[str | None] = mapped_column(String(20), nullable=True)
    confirmed_by: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    prep_status: Mapped[str] = mapped_column(
        String(20), default=VendorPrepStatus.PENDING.value, nullable=False
    )
    fulfillment_mode: Mapped[str] = mapped_column(
        String(24), default="STATION_BATCH", server_default="STATION_BATCH", nullable=False
    )
    seller_handed_over_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    buyer_confirmed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class OrderItem(UUIDPrimaryKeyMixin, Base):
    """Bảng order_items — Chi tiết từng món trong vendor_order kèm ghi chú & bồi hoàn thiếu món."""

    __tablename__ = "order_items"

    vendor_order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendor_orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("products.id", ondelete="RESTRICT"),
        nullable=False,
    )
    product_name: Mapped[str] = mapped_column(String(140), nullable=False)
    qty: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[int] = mapped_column(Integer, nullable=False)
    capacity_units_total: Mapped[int] = mapped_column(Integer, nullable=False)
    customer_note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    missing_qty: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    compensation_choice: Mapped[str] = mapped_column(
        String(16), default=CompensationChoice.NONE.value, nullable=False
    )
