"""Pydantic schemas cho module Payments & Đối soát 95%/5% khớp shared-types/src/finance.ts."""

from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.modules.orders.models import PaymentStatus
from app.modules.payments.models import (
    PaymentProvider,
    PayoutStatus,
    SettlementBatchStatus,
)


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    order_id: uuid.UUID
    provider: PaymentProvider
    external_tx_id: str | None
    transfer_content: str
    amount: int
    status: PaymentStatus
    raw_verified_at: datetime | None
    created_at: datetime


class SepayWebhookPayload(BaseModel):
    """Khớp SepayWebhookPayloadSchema trong packages/shared-types/src/finance.ts."""

    external_tx_id: str = Field(..., min_length=4, max_length=128)
    transfer_content: str = Field(..., min_length=3, max_length=200)
    transfer_amount: int = Field(..., gt=0, le=100_000_000)
    gateway_name: str = Field(..., min_length=2, max_length=60)
    transaction_date: datetime


class SepayWebhookResult(BaseModel):
    processed: bool
    already_processed: bool
    payment_id: uuid.UUID | None = None
    order_id: uuid.UUID | None = None
    message: str


class CreateSettlementBatchRequest(BaseModel):
    slot_id: uuid.UUID
    service_date: date


class VendorSettlementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    batch_id: uuid.UUID
    vendor_id: uuid.UUID
    gross_completed_amount: int
    commission_deducted: int
    pending_dispute_amount: int
    net_payable_amount: int
    payout_status: PayoutStatus
    payout_idempotency_key: str | None
    payout_tx_ref: str | None
    approved_by: uuid.UUID | None
    paid_at: datetime | None


class SettlementBatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    batch_code: str
    slot_id: uuid.UUID
    service_date: date
    status: SettlementBatchStatus
    created_at: datetime
    vendor_settlements: list[VendorSettlementOut] = Field(default_factory=list)


class PayVendorSettlementRequest(BaseModel):
    payout_idempotency_key: str = Field(
        ..., min_length=16, max_length=128, pattern=r"^[A-Za-z0-9:_-]+$"
    )
    payout_tx_ref: str = Field(..., min_length=4, max_length=128)


class OrderVietQrOut(BaseModel):
    order_id: uuid.UUID
    short_code: str
    payment_id: uuid.UUID
    bank_bin: str
    bank_code: str
    account_no: str
    account_name: str
    amount: int
    transfer_content: str
    qr_image_url: str
    deeplink_url: str
    payment_status: PaymentStatus
    order_status: str
    expires_at: datetime | None = None
    remaining_seconds: int = 0
