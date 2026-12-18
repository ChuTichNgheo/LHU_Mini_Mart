"""Pydantic schemas cho module Orders khớp packages/shared-types/src/order.ts."""

from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.modules.orders.models import (
    CompensationChoice,
    DeliveryMode,
    OrderStatus,
    PaymentMethod,
    PaymentRecipientType,
    PaymentStatus,
    VendorPrepStatus,
)
from app.modules.vendors.models import VendorConfirmationMode


class PaperLabelOut(BaseModel):
    """Khung Tem giấy 4 ô (Privacy-by-Design — cấm tuyệt đối MSSV/SĐT/họ tên đầy đủ)."""

    model_config = ConfigDict(extra="forbid")

    campus_short_code: str
    room_code: str
    order_short_code: str
    package_index: int
    package_total: int


class CreateOrderItemInput(BaseModel):
    product_id: uuid.UUID
    qty: int = Field(..., ge=1, le=20)
    customer_note: str | None = Field(default=None, max_length=200)


class CreateOrderRequest(BaseModel):
    idempotency_key: str = Field(..., min_length=16, max_length=128, pattern=r"^[A-Za-z0-9:_-]+$")
    delivery_mode: DeliveryMode = DeliveryMode.BATCH
    campus_id: uuid.UUID
    station_id: uuid.UUID | None = None
    fallback_location_id: uuid.UUID | None = None
    allow_fallback_drop: bool = False
    slot_id: uuid.UUID
    service_date: date | None = None
    payment_method: PaymentMethod
    promotion_code: str | None = Field(default=None, min_length=3, max_length=32)
    items: list[CreateOrderItemInput] = Field(..., min_length=1, max_length=30)


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    vendor_order_id: uuid.UUID
    product_id: uuid.UUID
    product_name: str
    qty: int
    unit_price: int
    capacity_units_total: int
    customer_note: str | None
    missing_qty: int
    compensation_choice: CompensationChoice


class VendorOrderOut(BaseModel):
    id: uuid.UUID
    order_id: uuid.UUID
    vendor_id: uuid.UUID
    short_code: str
    package_count: int
    subtotal: int
    commission_rate_snapshot: float
    commission_amount: int
    net_vendor_amount: int
    payment_recipient_type: PaymentRecipientType
    confirm_mode: VendorConfirmationMode | None
    confirmed_by: uuid.UUID | None
    confirmed_at: datetime | None
    prep_status: VendorPrepStatus
    fulfillment_mode: str = "STATION_BATCH"
    seller_handed_over_at: datetime | None = None
    buyer_confirmed_at: datetime | None = None
    paper_labels: list[PaperLabelOut]
    items: list[OrderItemOut]


class VendorOrderFeedItemOut(VendorOrderOut):
    """Bản ghi đơn bếp cho Giao diện Quán đối tác (kèm thời gian đặt, đợt giao & trạng thái)."""

    created_at: datetime
    slot_id: uuid.UUID
    slot_label: str | None = None
    collect_start_at: str | None = None
    order_status: OrderStatus
    payment_status: PaymentStatus
    vendor_short_name: str


class OrderOut(BaseModel):
    id: uuid.UUID
    short_code: str
    customer_id: uuid.UUID
    delivery_mode: DeliveryMode
    campus_id: uuid.UUID
    station_id: uuid.UUID | None
    fallback_location_id: uuid.UUID | None
    allow_fallback_drop: bool
    slot_id: uuid.UUID
    service_date: date
    items_subtotal: int
    discount_amount: int
    promotion_code: str | None
    shipping_fee: int
    total_amount: int
    payment_method: PaymentMethod
    payment_status: PaymentStatus
    order_status: OrderStatus
    payment_id: uuid.UUID | None = None
    transfer_content: str | None = None
    payment_expires_at: datetime | None = None
    customer_phone_snapshot: str | None = None
    vendor_orders: list[VendorOrderOut]
    created_at: datetime


class ShortageReportRequest(BaseModel):
    missing_qty: int = Field(..., ge=1, le=50)
    compensation_choice: CompensationChoice
