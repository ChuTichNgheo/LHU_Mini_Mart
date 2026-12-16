"""Nghiệp vụ Quán đối tác: CRUD, Hybrid confirmation, hoa hồng & tuân thủ pháp lý."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import ForbiddenError, NotFoundError
from app.core.rbac import CurrentUser, UserRole
from app.core.slug import slugify_vi
from app.modules.auth.models import User
from app.modules.campuses.models import DeliveryZone
from app.modules.catalog.models import Product
from app.modules.catalog.schemas import ProductOut
from app.modules.vendors.models import (
    ComplianceStatus,
    Vendor,
    VendorCommissionHistory,
    VendorCompliance,
    VendorStatus,
    VendorType,
)
from app.modules.vendors.schemas import (
    VendorCommissionHistoryOut,
    VendorCommissionUpdate,
    VendorComplianceOut,
    VendorComplianceUpdate,
    VendorCreate,
    VendorHybridModeUpdate,
    VendorOut,
    VendorPublicDetailOut,
    VendorStatusUpdate,
    mask_bank_account,
)


def _to_compliance_out(row: VendorCompliance) -> VendorComplianceOut:
    return VendorComplianceOut(
        vendor_id=row.vendor_id,
        ekyc_status=ComplianceStatus(row.ekyc_status),
        legal_entity_info=row.legal_entity_info,
        food_safety_status=ComplianceStatus(row.food_safety_status),
        contract_signed_at=row.contract_signed_at,
        payout_bank_code=row.payout_bank_code,
        payout_bank_account_masked=mask_bank_account(row.payout_bank_account),
        is_eligible=row.is_eligible,
    )


def _ensure_owner_or_admin(vendor: Vendor, actor: CurrentUser) -> None:
    if actor.role == UserRole.ADMIN:
        return
    if actor.role == UserRole.VENDOR and vendor.owner_user_id == actor.id:
        return
    raise ForbiddenError(
        message="Bạn chỉ được thao tác trên quán đối tác thuộc quyền quản lý của mình",
        code="VENDOR_ACCESS_DENIED",
    )


async def list_vendors(
    db: AsyncSession,
    *,
    zone_id: uuid.UUID | None = None,
    vendor_status: VendorStatus | None = None,
    vendor_type: VendorType | None = None,
) -> list[VendorOut]:
    stmt = select(Vendor).where(Vendor.approval_status == "APPROVED").order_by(Vendor.name)
    if zone_id is not None:
        stmt = stmt.where(Vendor.zone_id == zone_id)
    if vendor_status is not None:
        stmt = stmt.where(Vendor.vendor_status == vendor_status.value)
    if vendor_type is not None:
        stmt = stmt.where(Vendor.vendor_type == vendor_type.value)
    rows = (await db.execute(stmt)).scalars().all()
    return [VendorOut.model_validate(row) for row in rows]


async def _ensure_unique_vendor_slug(db: AsyncSession, raw_base: str) -> str:
    base = slugify_vi(raw_base, max_length=120)
    candidate = base
    suffix = 2
    while True:
        exists = (
            await db.execute(select(Vendor.id).where(Vendor.slug == candidate))
        ).scalar_one_or_none()
        if exists is None:
            return candidate
        candidate = f"{base}-{suffix}"
        suffix += 1


async def get_vendor(db: AsyncSession, vendor_id: uuid.UUID) -> VendorOut:
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")
    return VendorOut.model_validate(vendor)


async def get_vendor_by_slug(db: AsyncSession, slug: str) -> VendorPublicDetailOut:
    cleaned = slug.strip().lower()
    vendor = (await db.execute(select(Vendor).where(Vendor.slug == cleaned))).scalar_one_or_none()
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")

    compliance = await db.get(VendorCompliance, vendor.id)
    products = (
        (
            await db.execute(
                select(Product)
                .where(Product.vendor_id == vendor.id, Product.is_active.is_(True))
                .order_by(Product.sold_today.desc(), Product.base_price)
            )
        )
        .scalars()
        .all()
    )

    return VendorPublicDetailOut(
        vendor=VendorOut.model_validate(vendor),
        food_safety_status=ComplianceStatus(
            compliance.food_safety_status if compliance else ComplianceStatus.PENDING.value
        ),
        is_verified_partner=bool(compliance and compliance.is_eligible),
        products=[ProductOut.model_validate(p).model_dump(mode="json") for p in products],
    )


async def create_vendor(db: AsyncSession, payload: VendorCreate, admin: CurrentUser) -> VendorOut:
    owner = await db.get(User, payload.owner_user_id)
    if owner is None:
        raise NotFoundError(message="Không tìm thấy tài khoản chủ quán", code="OWNER_NOT_FOUND")

    if await db.get(DeliveryZone, payload.zone_id) is None:
        raise NotFoundError(message="Không tìm thấy vùng giao hàng", code="ZONE_NOT_FOUND")

    resolved_slug = await _ensure_unique_vendor_slug(db, payload.slug or payload.name)

    vendor = Vendor(
        owner_user_id=payload.owner_user_id,
        name=payload.name.strip(),
        short_name=payload.short_name.strip(),
        slug=resolved_slug,
        cover_image_url=payload.cover_image_url,
        story=payload.story,
        vendor_type=payload.vendor_type.value,
        zone_id=payload.zone_id,
        confirmation_mode=payload.confirmation_mode.value,
        vendor_status=payload.vendor_status.value,
        total_portions_per_slot=payload.total_portions_per_slot,
        current_commission_rate=payload.current_commission_rate,
        map_x=payload.map_x,
        map_y=payload.map_y,
    )
    db.add(vendor)
    await db.flush()

    # Khởi tạo hồ sơ compliance và bản ghi lịch sử hoa hồng ban đầu trong cùng transaction
    db.add(VendorCompliance(vendor_id=vendor.id))
    db.add(
        VendorCommissionHistory(
            vendor_id=vendor.id,
            rate=vendor.current_commission_rate,
            effective_from=datetime.now(UTC),
        )
    )

    # Nâng quyền chủ quán thành VENDOR nếu hiện tại là CUSTOMER
    if owner.role == UserRole.CUSTOMER.value:
        owner.role = UserRole.VENDOR.value

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_CREATED",
        target_table="vendors",
        target_id=vendor.id,
        payload_json={
            "name": vendor.name,
            "vendor_type": vendor.vendor_type,
            "commission_rate": vendor.current_commission_rate,
        },
    )
    await db.commit()
    await db.refresh(vendor)
    return VendorOut.model_validate(vendor)


async def update_vendor_status(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: VendorStatusUpdate,
    actor: CurrentUser,
) -> VendorOut:
    """Cập nhật trạng thái lớp 2 của quán (độc lập với trạng thái cơ sở)."""
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")
    _ensure_owner_or_admin(vendor, actor)

    previous_status = vendor.vendor_status
    vendor.vendor_status = payload.vendor_status.value

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="VENDOR_STATUS_UPDATED",
        target_table="vendors",
        target_id=vendor.id,
        payload_json={
            "from": previous_status,
            "to": vendor.vendor_status,
            "reason": payload.reason,
        },
    )
    await db.commit()
    await db.refresh(vendor)
    return VendorOut.model_validate(vendor)


async def update_hybrid_confirmation_mode(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: VendorHybridModeUpdate,
    admin: CurrentUser,
) -> VendorOut:
    """Admin chuyển đổi chế độ Hybrid (SELF_MANAGED <-> LHU_ASSISTED) có audit log."""
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")

    previous_mode = vendor.confirmation_mode
    vendor.confirmation_mode = payload.confirmation_mode.value

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_HYBRID_MODE_UPDATED",
        target_table="vendors",
        target_id=vendor.id,
        payload_json={
            "from": previous_mode,
            "to": vendor.confirmation_mode,
            "reason": payload.reason,
        },
    )
    await db.commit()
    await db.refresh(vendor)
    return VendorOut.model_validate(vendor)


async def update_commission_rate(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: VendorCommissionUpdate,
    admin: CurrentUser,
) -> VendorOut:
    """Đổi tỷ lệ hoa hồng: đóng kỳ hiệu lực cũ, ghi bản ghi lịch sử mới, không hồi tố đơn cũ."""
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")

    now = datetime.now(UTC)
    active_history = (
        (
            await db.execute(
                select(VendorCommissionHistory).where(
                    VendorCommissionHistory.vendor_id == vendor.id,
                    VendorCommissionHistory.effective_to.is_(None),
                )
            )
        )
        .scalars()
        .all()
    )
    for row in active_history:
        row.effective_to = now

    previous_rate = vendor.current_commission_rate
    vendor.current_commission_rate = payload.rate
    db.add(
        VendorCommissionHistory(
            vendor_id=vendor.id,
            rate=payload.rate,
            effective_from=now,
        )
    )
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_COMMISSION_UPDATED",
        target_table="vendors",
        target_id=vendor.id,
        payload_json={"from": previous_rate, "to": payload.rate, "reason": payload.reason},
    )
    await db.commit()
    await db.refresh(vendor)
    return VendorOut.model_validate(vendor)


async def list_commission_history(
    db: AsyncSession, vendor_id: uuid.UUID, actor: CurrentUser
) -> list[VendorCommissionHistoryOut]:
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")
    _ensure_owner_or_admin(vendor, actor)

    rows = (
        (
            await db.execute(
                select(VendorCommissionHistory)
                .where(VendorCommissionHistory.vendor_id == vendor_id)
                .order_by(VendorCommissionHistory.effective_from.desc())
            )
        )
        .scalars()
        .all()
    )
    return [VendorCommissionHistoryOut.model_validate(row) for row in rows]


async def get_vendor_compliance(
    db: AsyncSession, vendor_id: uuid.UUID, actor: CurrentUser
) -> VendorComplianceOut:
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")
    _ensure_owner_or_admin(vendor, actor)

    compliance = await db.get(VendorCompliance, vendor_id)
    if compliance is None:
        compliance = VendorCompliance(vendor_id=vendor_id)
        db.add(compliance)
        await db.commit()
        await db.refresh(compliance)
    return _to_compliance_out(compliance)


async def upsert_vendor_compliance(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: VendorComplianceUpdate,
    admin: CurrentUser,
) -> VendorComplianceOut:
    """Cập nhật hồ sơ eKYC / ATTP / ngân hàng đối soát và tự tính is_eligible."""
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")

    compliance = await db.get(VendorCompliance, vendor_id)
    if compliance is None:
        compliance = VendorCompliance(vendor_id=vendor_id)
        db.add(compliance)

    compliance.ekyc_status = payload.ekyc_status.value
    compliance.legal_entity_info = payload.legal_entity_info
    compliance.food_safety_status = payload.food_safety_status.value
    compliance.contract_signed_at = payload.contract_signed_at
    compliance.payout_bank_code = payload.payout_bank_code
    if payload.payout_bank_account is not None:
        compliance.payout_bank_account = payload.payout_bank_account.strip()

    # Đủ điều kiện đối soát khi eKYC + ATTP VERIFIED + đã ký hợp đồng + có STK nhận tiền
    compliance.is_eligible = (
        compliance.ekyc_status == ComplianceStatus.VERIFIED.value
        and compliance.food_safety_status == ComplianceStatus.VERIFIED.value
        and compliance.contract_signed_at is not None
        and bool(compliance.payout_bank_code)
        and bool(compliance.payout_bank_account)
    )

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_COMPLIANCE_UPDATED",
        target_table="vendor_compliance",
        target_id=vendor_id,
        payload_json={
            "ekyc_status": compliance.ekyc_status,
            "food_safety_status": compliance.food_safety_status,
            "is_eligible": compliance.is_eligible,
        },
    )
    await db.commit()
    await db.refresh(compliance)
    return _to_compliance_out(compliance)
