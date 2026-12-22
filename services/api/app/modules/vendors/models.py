"""ORM Models cho Quán đối tác / Kho nội bộ LHU / Shop SV, Compliance & Lịch sử hoa hồng."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from enum import StrEnum

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class VendorType(StrEnum):
    PARTNER = "PARTNER"
    LHU_INTERNAL = "LHU_INTERNAL"
    STUDENT_SHOP = "STUDENT_SHOP"


class ApprovalStatus(StrEnum):
    """Trạng thái duyệt hồ sơ mở Shop Sinh viên & kiểm duyệt sản phẩm."""

    PENDING_REVIEW = "PENDING_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class FulfillmentMode(StrEnum):
    """Hình thức giao nhận: qua Trạm Ngăn A–F (3k ship) hoặc Tự giao trong sân trường (0đ ship)."""

    STATION_BATCH = "STATION_BATCH"
    CAMPUS_MEETUP = "CAMPUS_MEETUP"


class VendorConfirmationMode(StrEnum):
    """Cơ chế xác nhận đơn Hybrid: Quán tự bấm hoặc Admin tiếp quản khi quá hạn."""

    SELF_MANAGED = "SELF_MANAGED"
    LHU_ASSISTED = "LHU_ASSISTED"


class VendorStatus(StrEnum):
    """Lớp trạng thái 2 — Trạng thái riêng của quán (tách biệt trạng thái cơ sở)."""

    OPEN = "OPEN"
    PAUSED = "PAUSED"
    OVERLOADED = "OVERLOADED"
    CLOSED_BY_SLOT = "CLOSED_BY_SLOT"


class ComplianceStatus(StrEnum):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    EXPIRED = "EXPIRED"
    REJECTED = "REJECTED"


class VendorCampus(Base):
    """Bảng nối nhiều-nhiều vendor_campuses — Xác định các cơ sở mỗi Quán/Kho/Shop SV phục vụ."""

    __tablename__ = "vendor_campuses"

    vendor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendors.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )
    campus_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("campuses.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )


class Vendor(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng vendors — Quán đối tác quanh LHU, Kho bán lẻ nội bộ LHU & Shop Sinh viên."""

    __tablename__ = "vendors"

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    short_name: Mapped[str] = mapped_column(String(32), nullable=False)
    slug: Mapped[str | None] = mapped_column(String(140), unique=True, index=True, nullable=True)
    cover_image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    story: Mapped[str | None] = mapped_column(String(600), nullable=True)
    vendor_type: Mapped[str] = mapped_column(
        String(20), default=VendorType.PARTNER.value, nullable=False
    )
    confirmation_mode: Mapped[str] = mapped_column(
        String(20), default=VendorConfirmationMode.SELF_MANAGED.value, nullable=False
    )
    vendor_status: Mapped[str] = mapped_column(
        String(20), default=VendorStatus.OPEN.value, nullable=False
    )
    total_portions_per_slot: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    current_commission_rate: Mapped[float] = mapped_column(Float, default=0.05, nullable=False)
    map_x: Mapped[float | None] = mapped_column(Float, nullable=True)
    map_y: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_pinned: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    # Trường mở rộng cho Shop Sinh viên LHU (STUDENT_SHOP) & kiểm duyệt hồ sơ
    student_faculty: Mapped[str | None] = mapped_column(String(100), nullable=True)
    student_card_photo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    approval_status: Mapped[str] = mapped_column(
        String(20), default=ApprovalStatus.APPROVED.value, server_default="APPROVED", nullable=False
    )
    approval_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    supported_fulfillment: Mapped[list[str]] = mapped_column(
        JSON, default=lambda: [FulfillmentMode.STATION_BATCH.value], nullable=False
    )


class VendorCompliance(TimestampMixin, Base):
    """Bảng vendor_compliance — Hồ sơ eKYC / ATTP / tài khoản đối soát theo NĐ 248/2026."""

    __tablename__ = "vendor_compliance"

    vendor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendors.id", ondelete="CASCADE"),
        primary_key=True,
    )
    ekyc_status: Mapped[str] = mapped_column(
        String(20), default=ComplianceStatus.PENDING.value, nullable=False
    )
    legal_entity_info: Mapped[str | None] = mapped_column(String(300), nullable=True)
    food_safety_status: Mapped[str] = mapped_column(
        String(20), default=ComplianceStatus.PENDING.value, nullable=False
    )
    contract_signed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    payout_bank_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    # Lưu ở server cho đối soát; API response BẮT BUỘC che bớt dạng ****1234
    payout_bank_account: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_eligible: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class VendorCommissionHistory(UUIDPrimaryKeyMixin, Base):
    """Bảng vendor_commission_history — Lịch sử thay đổi tỷ lệ hoa hồng của quán."""

    __tablename__ = "vendor_commission_history"

    vendor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    rate: Mapped[float] = mapped_column(Float, nullable=False)
    effective_from: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )
    effective_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
