"""Nghiệp vụ Quán đối tác: CRUD, gán cơ sở phục vụ, ghim bản đồ, Hybrid confirm & hoa hồng."""

from __future__ import annotations

import secrets
import uuid
from collections import defaultdict
from datetime import UTC, datetime

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.cache_sync import (
    invalidate_campuses_cache,
    invalidate_products_cache,
    trigger_customer_revalidate,
)
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError
from app.core.events import OPS_LIVE_CHANNEL, event_bus
from app.core.geo import MapPinUpdate
from app.core.rbac import CurrentUser, UserRole
from app.core.security import hash_password
from app.core.slug import slugify_vi
from app.modules.auth.models import LhuVerifiedStatus, User
from app.modules.campuses.models import Campus
from app.modules.catalog.models import Product
from app.modules.catalog.schemas import ProductOut
from app.modules.vendors.models import (
    ComplianceStatus,
    Vendor,
    VendorCampus,
    VendorCommissionHistory,
    VendorCompliance,
    VendorStatus,
    VendorType,
)
from app.modules.vendors.schemas import (
    AdminVendorAccountOut,
    VendorAccountProvisionOut,
    VendorAccountProvisionRequest,
    VendorAccountStatusUpdate,
    VendorCampusesUpdate,
    VendorCommissionHistoryOut,
    VendorCommissionUpdate,
    VendorComplianceOut,
    VendorComplianceUpdate,
    VendorCreate,
    VendorHybridModeUpdate,
    VendorOut,
    VendorOwnerAccountOut,
    VendorPasswordResetOut,
    VendorPasswordResetRequest,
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


def _generate_strong_vendor_password(length: int = 12) -> str:
    """Sinh mật khẩu ngẫu nhiên mạnh (hoa, thường, số, ký tự đặc biệt)."""
    upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
    lower = "abcdefghijkmnopqrstuvwxyz"
    digits = "23456789"
    specials = "@#$%!"
    pool = upper + lower + digits + specials
    chars = [
        secrets.choice(upper),
        secrets.choice(lower),
        secrets.choice(digits),
        secrets.choice(specials),
        *(secrets.choice(pool) for _ in range(max(4, length - 4))),
    ]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


async def _notify_vendor_changed(vendor: Vendor, action: str) -> None:
    """Đồng bộ cache Redis, SSE vận hành và ISR storefront sau khi thay đổi thông tin quán."""
    await invalidate_campuses_cache()
    await invalidate_products_cache()
    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "VENDOR_UPDATED",
        {
            "vendor_id": str(vendor.id),
            "vendor_status": vendor.vendor_status,
            "is_pinned": vendor.is_pinned,
            "action": action,
        },
    )
    paths = ["/", "/map", "/checkout"]
    if vendor.slug:
        paths.append(f"/quan/{vendor.slug}")
    await trigger_customer_revalidate(paths, tags=["campuses", "vendors", "catalog"])


def _to_owner_account_out(user: User) -> VendorOwnerAccountOut:
    return VendorOwnerAccountOut(
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        is_active=user.is_active,
        locked_until=user.locked_until,
        created_at=user.created_at,
    )


async def validate_campus_ids(db: AsyncSession, campus_ids: list[uuid.UUID]) -> list[uuid.UUID]:
    """Loại trùng và kiểm tra toàn bộ campus_ids đều tồn tại trong bảng campuses."""
    unique_ids = list(dict.fromkeys(campus_ids))
    if not unique_ids:
        return []
    found = set(
        (await db.execute(select(Campus.id).where(Campus.id.in_(unique_ids)))).scalars().all()
    )
    missing = [str(cid) for cid in unique_ids if cid not in found]
    if missing:
        raise NotFoundError(
            message=f"Không tìm thấy cơ sở: {', '.join(missing)}",
            code="CAMPUS_NOT_FOUND",
        )
    return unique_ids


async def replace_vendor_campuses(
    db: AsyncSession, vendor_id: uuid.UUID, campus_ids: list[uuid.UUID]
) -> list[uuid.UUID]:
    """Ghi đè danh sách cơ sở phục vụ cho một nhà bán trong bảng vendor_campuses."""
    unique_ids = await validate_campus_ids(db, campus_ids)
    await db.execute(delete(VendorCampus).where(VendorCampus.vendor_id == vendor_id))
    for cid in unique_ids:
        db.add(VendorCampus(vendor_id=vendor_id, campus_id=cid))
    return unique_ids


async def hydrate_vendors_out(db: AsyncSession, vendors: list[Vendor]) -> list[VendorOut]:
    """Gắn danh sách campus_ids cho nhiều Vendor trong 1 truy vấn (không N+1)."""
    if not vendors:
        return []
    vendor_ids = [v.id for v in vendors]
    rows = (
        await db.execute(
            select(VendorCampus.vendor_id, VendorCampus.campus_id).where(
                VendorCampus.vendor_id.in_(vendor_ids)
            )
        )
    ).all()
    campuses_by_vendor: dict[uuid.UUID, list[uuid.UUID]] = defaultdict(list)
    for vid, cid in rows:
        campuses_by_vendor[vid].append(cid)

    result: list[VendorOut] = []
    for vendor in vendors:
        dto = VendorOut.model_validate(vendor)
        dto.campus_ids = campuses_by_vendor.get(vendor.id, [])
        result.append(dto)
    return result


async def hydrate_vendor_out(db: AsyncSession, vendor: Vendor) -> VendorOut:
    return (await hydrate_vendors_out(db, [vendor]))[0]


async def ensure_vendor_account_active(db: AsyncSession, actor: CurrentUser) -> None:
    """Chặn ngay các thao tác của chủ quán nếu Admin đã khóa tài khoản (kể cả khi còn JWT)."""
    if actor.role != UserRole.VENDOR:
        return
    user = await db.get(User, actor.id)
    if user is None or not user.is_active:
        raise UnauthorizedError(
            message="Tài khoản quán đang bị tạm khóa bởi quản trị viên LHU Mini Mart",
            code="ACCOUNT_DISABLED",
        )


async def get_my_vendor(db: AsyncSession, actor: CurrentUser) -> VendorOut:
    await ensure_vendor_account_active(db, actor)
    stmt = (
        select(Vendor)
        .where(Vendor.owner_user_id == actor.id)
        .order_by(Vendor.created_at.desc())
    )
    vendor = (await db.execute(stmt)).scalars().first()
    if vendor is None:
        raise NotFoundError(
            message="Tài khoản này chưa được gắn với quán đối tác nào",
            code="VENDOR_NOT_FOUND",
        )
    return await hydrate_vendor_out(db, vendor)


async def list_admin_vendor_accounts(
    db: AsyncSession,
    *,
    vendor_type: VendorType | None = None,
) -> list[AdminVendorAccountOut]:
    stmt = select(Vendor).order_by(Vendor.created_at.desc())
    if vendor_type is not None:
        stmt = stmt.where(Vendor.vendor_type == vendor_type.value)
    vendors = list((await db.execute(stmt)).scalars().all())
    if not vendors:
        return []

    owner_ids = {v.owner_user_id for v in vendors}
    vendor_ids = {v.id for v in vendors}

    users_rows = (
        (await db.execute(select(User).where(User.id.in_(owner_ids)))).scalars().all()
    )
    users_by_id = {u.id: u for u in users_rows}

    comp_rows = (
        (
            await db.execute(
                select(VendorCompliance).where(VendorCompliance.vendor_id.in_(vendor_ids))
            )
        )
        .scalars()
        .all()
    )
    comp_by_vendor = {c.vendor_id: c for c in comp_rows}

    hydrated = await hydrate_vendors_out(db, vendors)
    results: list[AdminVendorAccountOut] = []
    for vendor_dto in hydrated:
        owner = users_by_id.get(vendor_dto.owner_user_id)
        if owner is None:
            continue
        comp = comp_by_vendor.get(vendor_dto.id)
        results.append(
            AdminVendorAccountOut(
                vendor=vendor_dto,
                account=_to_owner_account_out(owner),
                compliance=_to_compliance_out(comp) if comp is not None else None,
            )
        )
    return results


async def provision_vendor_account(
    db: AsyncSession,
    payload: VendorAccountProvisionRequest,
    admin: CurrentUser,
) -> VendorAccountProvisionOut:
    """Admin tạo quán đối tác & cấp tài khoản VENDOR trong 1 transaction nguyên tử."""
    existing_email = (
        await db.execute(select(User.id).where(User.email == payload.owner_email))
    ).scalar_one_or_none()
    if existing_email is not None:
        raise ConflictError(
            message="Email này đã tồn tại trên hệ thống, vui lòng dùng email khác cho quán",
            code="EMAIL_ALREADY_EXISTS",
        )

    valid_campus_ids = await validate_campus_ids(db, payload.campus_ids)

    issued_password = (
        payload.initial_password.strip()
        if payload.initial_password and payload.initial_password.strip()
        else _generate_strong_vendor_password()
    )

    owner = User(
        email=payload.owner_email,
        password_hash=hash_password(issued_password),
        full_name=payload.owner_full_name.strip(),
        phone=payload.owner_phone,
        role=UserRole.VENDOR.value,
        lhu_verified_status=LhuVerifiedStatus.VERIFIED.value,
        is_active=True,
    )
    db.add(owner)
    await db.flush()

    resolved_slug = await _ensure_unique_vendor_slug(db, payload.name)
    vendor = Vendor(
        owner_user_id=owner.id,
        name=payload.name.strip(),
        short_name=payload.short_name.strip(),
        slug=resolved_slug,
        vendor_type=payload.vendor_type.value,
        confirmation_mode=payload.confirmation_mode.value,
        vendor_status=VendorStatus.OPEN.value,
        total_portions_per_slot=payload.total_portions_per_slot,
        current_commission_rate=payload.current_commission_rate,
        map_x=payload.map_x,
        map_y=payload.map_y,
        is_pinned=payload.is_pinned,
    )
    db.add(vendor)
    await db.flush()

    for cid in valid_campus_ids:
        db.add(VendorCampus(vendor_id=vendor.id, campus_id=cid))

    db.add(VendorCompliance(vendor_id=vendor.id))
    db.add(
        VendorCommissionHistory(
            vendor_id=vendor.id,
            rate=vendor.current_commission_rate,
            effective_from=datetime.now(UTC),
        )
    )

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_ACCOUNT_PROVISIONED",
        target_table="vendors",
        target_id=vendor.id,
        payload_json={
            "vendor_name": vendor.name,
            "owner_email": owner.email,
            "vendor_type": vendor.vendor_type,
            "campus_ids": [str(c) for c in valid_campus_ids],
            "commission_rate": vendor.current_commission_rate,
        },
    )
    await db.commit()
    await db.refresh(owner)
    await db.refresh(vendor)
    await _notify_vendor_changed(vendor, "VENDOR_ACCOUNT_PROVISIONED")

    return VendorAccountProvisionOut(
        vendor=await hydrate_vendor_out(db, vendor),
        account=_to_owner_account_out(owner),
        issued_password=issued_password,
    )


async def update_vendor_account_status(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: VendorAccountStatusUpdate,
    admin: CurrentUser,
) -> AdminVendorAccountOut:
    """Admin khóa hoặc mở khóa tài khoản đăng nhập của Quán đối tác."""
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")
    owner = await db.get(User, vendor.owner_user_id)
    if owner is None:
        raise NotFoundError(message="Không tìm thấy tài khoản chủ quán", code="OWNER_NOT_FOUND")

    previous_active = owner.is_active
    owner.is_active = payload.is_active
    if payload.is_active:
        owner.failed_login_attempts = 0
        owner.locked_until = None
    elif payload.pause_vendor_when_locking:
        vendor.vendor_status = VendorStatus.PAUSED.value

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_ACCOUNT_UNLOCKED" if payload.is_active else "VENDOR_ACCOUNT_LOCKED",
        target_table="users",
        target_id=owner.id,
        payload_json={
            "vendor_id": str(vendor.id),
            "from_active": previous_active,
            "to_active": owner.is_active,
            "vendor_status": vendor.vendor_status,
            "reason": payload.reason,
        },
    )
    await db.commit()
    await db.refresh(owner)
    await db.refresh(vendor)
    await _notify_vendor_changed(
        vendor,
        "VENDOR_ACCOUNT_UNLOCKED" if payload.is_active else "VENDOR_ACCOUNT_LOCKED",
    )

    comp = await db.get(VendorCompliance, vendor.id)
    return AdminVendorAccountOut(
        vendor=await hydrate_vendor_out(db, vendor),
        account=_to_owner_account_out(owner),
        compliance=_to_compliance_out(comp) if comp is not None else None,
    )


async def reset_vendor_account_password(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: VendorPasswordResetRequest,
    admin: CurrentUser,
) -> VendorPasswordResetOut:
    """Admin đặt lại mật khẩu cho tài khoản quán và gỡ khóa đăng nhập sai (nếu có)."""
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")
    owner = await db.get(User, vendor.owner_user_id)
    if owner is None:
        raise NotFoundError(message="Không tìm thấy tài khoản chủ quán", code="OWNER_NOT_FOUND")

    issued_password = (
        payload.new_password.strip()
        if payload.new_password and payload.new_password.strip()
        else _generate_strong_vendor_password()
    )
    was_locked = owner.locked_until is not None or owner.failed_login_attempts > 0
    owner.password_hash = hash_password(issued_password)
    owner.failed_login_attempts = 0
    owner.locked_until = None

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_ACCOUNT_PASSWORD_RESET",
        target_table="users",
        target_id=owner.id,
        payload_json={
            "vendor_id": str(vendor.id),
            "owner_email": owner.email,
            "unlocked_brute_force": was_locked,
            "reason": payload.reason,
        },
    )
    await db.commit()
    return VendorPasswordResetOut(
        vendor_id=vendor.id,
        owner_email=owner.email,
        issued_password=issued_password,
        unlocked_account=was_locked,
    )


async def list_vendors(
    db: AsyncSession,
    *,
    campus_id: uuid.UUID | None = None,
    vendor_status: VendorStatus | None = None,
    vendor_type: VendorType | None = None,
    is_pinned: bool | None = None,
) -> list[VendorOut]:
    stmt = select(Vendor).where(Vendor.approval_status == "APPROVED").order_by(Vendor.name)
    if campus_id is not None:
        stmt = stmt.where(
            Vendor.id.in_(
                select(VendorCampus.vendor_id).where(VendorCampus.campus_id == campus_id)
            )
        )
    if vendor_status is not None:
        stmt = stmt.where(Vendor.vendor_status == vendor_status.value)
    if vendor_type is not None:
        stmt = stmt.where(Vendor.vendor_type == vendor_type.value)
    if is_pinned is not None:
        stmt = stmt.where(Vendor.is_pinned.is_(is_pinned))
    rows = list((await db.execute(stmt)).scalars().all())
    return await hydrate_vendors_out(db, rows)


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
    return await hydrate_vendor_out(db, vendor)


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
                .where(
                    Product.vendor_id == vendor.id,
                    Product.is_active.is_(True),
                    Product.deleted_at.is_(None),
                )
                .order_by(Product.sold_today.desc(), Product.base_price)
            )
        )
        .scalars()
        .all()
    )

    return VendorPublicDetailOut(
        vendor=await hydrate_vendor_out(db, vendor),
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

    valid_campus_ids = await validate_campus_ids(db, payload.campus_ids)
    resolved_slug = await _ensure_unique_vendor_slug(db, payload.slug or payload.name)

    vendor = Vendor(
        owner_user_id=payload.owner_user_id,
        name=payload.name.strip(),
        short_name=payload.short_name.strip(),
        slug=resolved_slug,
        cover_image_url=payload.cover_image_url,
        story=payload.story,
        vendor_type=payload.vendor_type.value,
        confirmation_mode=payload.confirmation_mode.value,
        vendor_status=payload.vendor_status.value,
        total_portions_per_slot=payload.total_portions_per_slot,
        current_commission_rate=payload.current_commission_rate,
        map_x=payload.map_x,
        map_y=payload.map_y,
        is_pinned=payload.is_pinned,
    )
    db.add(vendor)
    await db.flush()

    for cid in valid_campus_ids:
        db.add(VendorCampus(vendor_id=vendor.id, campus_id=cid))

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
            "campus_ids": [str(c) for c in valid_campus_ids],
            "commission_rate": vendor.current_commission_rate,
        },
    )
    await db.commit()
    await db.refresh(vendor)
    await _notify_vendor_changed(vendor, "VENDOR_CREATED")
    return await hydrate_vendor_out(db, vendor)


async def update_vendor_campuses(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: VendorCampusesUpdate,
    actor: CurrentUser,
) -> VendorOut:
    """Cập nhật danh sách cơ sở phục vụ cho Quán/Kho/Shop SV."""
    await ensure_vendor_account_active(db, actor)
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")
    _ensure_owner_or_admin(vendor, actor)

    valid_ids = await replace_vendor_campuses(db, vendor.id, payload.campus_ids)
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="VENDOR_CAMPUSES_UPDATED",
        target_table="vendor_campuses",
        target_id=vendor.id,
        payload_json={"campus_ids": [str(c) for c in valid_ids]},
    )
    await db.commit()
    await db.refresh(vendor)
    await _notify_vendor_changed(vendor, "VENDOR_CAMPUSES_UPDATED")
    return await hydrate_vendor_out(db, vendor)


async def update_vendor_pin(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: MapPinUpdate,
    admin: CurrentUser,
) -> VendorOut:
    """Admin gắn hoặc gỡ ghim tọa độ WGS84 cho Quán/Kho/Shop SV trên bản đồ."""
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")

    vendor.map_x = payload.map_x
    vendor.map_y = payload.map_y
    vendor.is_pinned = payload.is_pinned

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_PIN_UPDATED",
        target_table="vendors",
        target_id=vendor.id,
        payload_json={
            "name": vendor.name,
            "map_x": vendor.map_x,
            "map_y": vendor.map_y,
            "is_pinned": vendor.is_pinned,
        },
    )
    await db.commit()
    await db.refresh(vendor)
    await _notify_vendor_changed(vendor, "VENDOR_PIN_UPDATED")
    return await hydrate_vendor_out(db, vendor)


async def update_vendor_status(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: VendorStatusUpdate,
    actor: CurrentUser,
) -> VendorOut:
    """Cập nhật trạng thái lớp 2 của quán (độc lập với trạng thái cơ sở)."""
    await ensure_vendor_account_active(db, actor)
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
    await _notify_vendor_changed(vendor, "VENDOR_STATUS_UPDATED")
    return await hydrate_vendor_out(db, vendor)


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
    return await hydrate_vendor_out(db, vendor)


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
    return await hydrate_vendor_out(db, vendor)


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
