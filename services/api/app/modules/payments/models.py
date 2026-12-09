"""ORM Models cho Thanh toán (VietQR/SePay + COD) & Sổ Đối soát 95%/5%."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class PaymentProvider(StrEnum):
    SEPAY_SANDBOX = "SEPAY_SANDBOX"
    SEPAY_LIVE = "SEPAY_LIVE"
    COD_STATION = "COD_STATION"


class SettlementBatchStatus(StrEnum):
    OPEN = "OPEN"
    READY_FOR_REVIEW = "READY_FOR_REVIEW"
    APPROVED = "APPROVED"
    CLOSED = "CLOSED"


class PayoutStatus(StrEnum):
    UNPAID = "UNPAID"
    APPROVED = "APPROVED"
    PAID = "PAID"


class Payment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng payments — Giao dịch VietQR/SePay (external_tx_id unique chống trùng) & COD."""

    __tablename__ = "payments"

    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    provider: Mapped[str] = mapped_column(String(24), nullable=False)
    external_tx_id: Mapped[str | None] = mapped_column(
        String(128), unique=True, index=True, nullable=True
    )
    transfer_content: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="PENDING", nullable=False)
    raw_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SettlementBatch(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng settlement_batches — Kỳ đối soát theo từng đợt giao."""

    __tablename__ = "settlement_batches"
    __table_args__ = (UniqueConstraint("slot_id", "service_date", name="uq_settlement_slot_date"),)

    batch_code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    slot_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("delivery_slots.id", ondelete="RESTRICT"),
        nullable=False,
    )
    service_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), default=SettlementBatchStatus.OPEN.value, nullable=False
    )


class VendorSettlement(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng vendor_settlements — Sổ đối soát 95%/5% cho từng quán (chống chi trả 2 lần)."""

    __tablename__ = "vendor_settlements"
    __table_args__ = (UniqueConstraint("batch_id", "vendor_id", name="uq_settlement_batch_vendor"),)

    batch_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("settlement_batches.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    vendor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendors.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    gross_completed_amount: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    commission_deducted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pending_dispute_amount: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    net_payable_amount: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    payout_status: Mapped[str] = mapped_column(
        String(20), default=PayoutStatus.UNPAID.value, nullable=False
    )
    payout_idempotency_key: Mapped[str | None] = mapped_column(
        String(128), unique=True, nullable=True
    )
    payout_tx_ref: Mapped[str | None] = mapped_column(String(128), nullable=True)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
