"""Nghiệp vụ Góc Sinh Viên LHU: Đăng ký Shop, Duyệt hồ sơ, Duyệt sản phẩm & Chống hàng cấm."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.config import get_settings
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.events import OPS_LIVE_CHANNEL, event_bus
from app.core.rbac import CurrentUser, UserRole
from app.core.telegram import send_telegram_alert
from app.modules.auth.models import User
from app.modules.catalog.models import Category, Product, ProductSourceType
from app.modules.catalog.schemas import ProductOut
from app.modules.catalog.service import _ensure_unique_product_slug
from app.modules.orders.models import Order, VendorOrder
from app.modules.orders.schemas import VendorOrderOut
from app.modules.orders.service import _hydrate_order
from app.modules.student_shops.schemas import (
    AdminModerateProductRequest,
    AdminReviewShopRequest,
    MyStudentShopOut,
    StudentProductSubmitRequest,
    StudentShopApplyRequest,
)
from app.modules.vendors.models import (
    ApprovalStatus,
    Vendor,
    VendorCampus,
    VendorCommissionHistory,
    VendorCompliance,
    VendorConfirmationMode,
    VendorStatus,
    VendorType,
)
from app.modules.vendors.schemas import VendorCampusesUpdate, VendorOut
from app.modules.vendors.service import (
    _ensure_unique_vendor_slug,
    hydrate_vendor_out,
    hydrate_vendors_out,
    replace_vendor_campuses,
    validate_campus_ids,
)

DEFAULT_STUDENT_COMMISSION_RATE = 0.03


async def apply_student_shop(
    db: AsyncSession, payload: StudentShopApplyRequest, actor: CurrentUser
) -> VendorOut:
    """Bất kỳ tài khoản nào đăng ký mở Shop Sinh viên LHU -> chờ Admin duyệt 1 chạm."""
    existing = (
        await db.execute(
            select(Vendor).where(
                Vendor.owner_user_id == actor.id,
                Vendor.vendor_type == VendorType.STUDENT_SHOP.value,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(
            message="Tài khoản của bạn đã đăng ký một Shop Sinh viên trước đó",
            code="STUDENT_SHOP_ALREADY_EXISTS",
        )

    valid_campus_ids = await validate_campus_ids(db, payload.campus_ids)

    slug = await _ensure_unique_vendor_slug(db, payload.name)
    shop = Vendor(
        owner_user_id=actor.id,
        name=payload.name.strip(),
        short_name=payload.short_name.strip(),
        slug=slug,
        cover_image_url=payload.cover_image_url,
        story=payload.story.strip(),
        vendor_type=VendorType.STUDENT_SHOP.value,
        confirmation_mode=VendorConfirmationMode.SELF_MANAGED.value,
        vendor_status=VendorStatus.PAUSED.value,
        total_portions_per_slot=50,
        current_commission_rate=DEFAULT_STUDENT_COMMISSION_RATE,
        map_x=payload.map_x,
        map_y=payload.map_y,
        is_pinned=payload.is_pinned,
        student_faculty=payload.student_faculty.strip(),
        student_card_photo_url=payload.student_card_photo_url,
        approval_status=ApprovalStatus.PENDING_REVIEW.value,
        supported_fulfillment=[m.value for m in payload.supported_fulfillment],
    )
    db.add(shop)
    await db.flush()

    for cid in valid_campus_ids:
        db.add(VendorCampus(vendor_id=shop.id, campus_id=cid))

    db.add(VendorCompliance(vendor_id=shop.id))
    db.add(
        VendorCommissionHistory(
            vendor_id=shop.id,
            rate=DEFAULT_STUDENT_COMMISSION_RATE,
            effective_from=datetime.now(UTC),
        )
    )
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="STUDENT_SHOP_APPLIED",
        target_table="vendors",
        target_id=shop.id,
        payload_json={"name": shop.name, "faculty": shop.student_faculty},
    )
    await db.commit()
    await db.refresh(shop)

    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "STUDENT_SHOP_APPLIED",
        {"vendor_id": str(shop.id), "name": shop.name, "faculty": shop.student_faculty},
    )
    cfg = get_settings()
    if cfg.APP_ENV != "test":
        await send_telegram_alert(
            "Hồ sơ mở Shop Sinh viên mới",
            f"Shop: <b>{shop.name}</b> ({shop.student_faculty}) đang chờ Admin duyệt.",
            severity="INFO",
            settings=cfg,
        )
    return await hydrate_vendor_out(db, shop)


async def update_my_student_shop_campuses(
    db: AsyncSession, payload: VendorCampusesUpdate, actor: CurrentUser
) -> VendorOut:
    """Chủ Shop Sinh viên cập nhật danh sách cơ sở LHU phục vụ."""
    shop = (
        await db.execute(
            select(Vendor).where(
                Vendor.owner_user_id == actor.id,
                Vendor.vendor_type == VendorType.STUDENT_SHOP.value,
            )
        )
    ).scalar_one_or_none()
    if shop is None:
        raise NotFoundError(
            message="Bạn chưa đăng ký Shop Sinh viên LHU",
            code="STUDENT_SHOP_NOT_FOUND",
        )
    valid_ids = await replace_vendor_campuses(db, shop.id, payload.campus_ids)
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="STUDENT_SHOP_CAMPUSES_UPDATED",
        target_table="vendor_campuses",
        target_id=shop.id,
        payload_json={"campus_ids": [str(c) for c in valid_ids]},
    )
    await db.commit()
    await db.refresh(shop)
    return await hydrate_vendor_out(db, shop)


async def get_my_student_shop(db: AsyncSession, actor: CurrentUser) -> MyStudentShopOut:
    shop = (
        await db.execute(
            select(Vendor).where(
                Vendor.owner_user_id == actor.id,
                Vendor.vendor_type == VendorType.STUDENT_SHOP.value,
            )
        )
    ).scalar_one_or_none()
    if shop is None:
        return MyStudentShopOut(
            shop=None, products=[], pending_product_count=0, approved_product_count=0
        )

    products = (
        (
            await db.execute(
                select(Product)
                .where(Product.vendor_id == shop.id)
                .order_by(Product.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    pending_count = sum(
        1 for p in products if p.moderation_status == ApprovalStatus.PENDING_REVIEW.value
    )
    approved_count = sum(
        1 for p in products if p.moderation_status == ApprovalStatus.APPROVED.value
    )
    return MyStudentShopOut(
        shop=await hydrate_vendor_out(db, shop),
        products=[ProductOut.model_validate(p) for p in products],
        pending_product_count=pending_count,
        approved_product_count=approved_count,
    )


async def list_my_student_shop_orders(
    db: AsyncSession, actor: CurrentUser
) -> list[VendorOrderOut]:
    """Trả về danh sách kiện hàng (VendorOrder) gửi tới Shop Sinh viên của chủ shop hiện tại."""
    shop = (
        await db.execute(
            select(Vendor).where(
                Vendor.owner_user_id == actor.id,
                Vendor.vendor_type == VendorType.STUDENT_SHOP.value,
            )
        )
    ).scalar_one_or_none()
    if shop is None:
        return []

    vo_rows = (
        (
            await db.execute(
                select(VendorOrder)
                .join(Order, Order.id == VendorOrder.order_id)
                .where(VendorOrder.vendor_id == shop.id)
                .order_by(Order.created_at.desc())
                .limit(50)
            )
        )
        .scalars()
        .all()
    )
    if not vo_rows:
        return []

    result: list[VendorOrderOut] = []
    seen_order_cache: dict[uuid.UUID, list[VendorOrderOut]] = {}
    for vo in vo_rows:
        if vo.order_id not in seen_order_cache:
            order = await db.get(Order, vo.order_id)
            if order is None:
                seen_order_cache[vo.order_id] = []
            else:
                hydrated = await _hydrate_order(db, order)
                seen_order_cache[vo.order_id] = hydrated.vendor_orders
        matched = next((v for v in seen_order_cache[vo.order_id] if v.id == vo.id), None)
        if matched is not None:
            result.append(matched)
    return result


async def submit_student_product(
    db: AsyncSession, payload: StudentProductSubmitRequest, actor: CurrentUser
) -> ProductOut:
    """Sinh viên đăng sản phẩm mới -> luôn vào hàng chờ PENDING_REVIEW để Admin duyệt."""
    shop = (
        await db.execute(
            select(Vendor).where(
                Vendor.owner_user_id == actor.id,
                Vendor.vendor_type == VendorType.STUDENT_SHOP.value,
            )
        )
    ).scalar_one_or_none()
    if shop is None:
        raise NotFoundError(
            message="Bạn chưa đăng ký Shop Sinh viên LHU",
            code="STUDENT_SHOP_NOT_FOUND",
        )
    if shop.approval_status != ApprovalStatus.APPROVED.value:
        raise BadRequestError(
            message="Shop của bạn đang chờ Admin duyệt hoặc chưa được kích hoạt",
            code="STUDENT_SHOP_NOT_APPROVED",
        )
    if await db.get(Category, payload.category_id) is None:
        raise NotFoundError(message="Không tìm thấy danh mục", code="CATEGORY_NOT_FOUND")

    slug = await _ensure_unique_product_slug(db, payload.name)
    product = Product(
        vendor_id=shop.id,
        category_id=payload.category_id,
        source_type=ProductSourceType.STUDENT_SHOP.value,
        slug=slug,
        name=payload.name.strip(),
        description=payload.description,
        base_price=payload.base_price,
        capacity_units=payload.capacity_units,
        image_url=payload.image_url,
        gallery_urls=payload.gallery_urls,
        quick_notes=payload.quick_notes,
        tags=payload.tags,
        origin_type=payload.origin_type.value,
        stock_qty_simple=payload.stock_qty_simple,
        moderation_status=ApprovalStatus.PENDING_REVIEW.value,
        is_active=False,
    )
    db.add(product)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="STUDENT_PRODUCT_SUBMITTED",
        target_table="products",
        target_id=product.id,
        payload_json={
            "shop_id": str(shop.id),
            "name": product.name,
            "origin_type": product.origin_type,
        },
    )
    await db.commit()
    await db.refresh(product)

    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "STUDENT_PRODUCT_PENDING",
        {"product_id": str(product.id), "shop_name": shop.name, "name": product.name},
    )
    return ProductOut.model_validate(product)


async def list_pending_student_shops(db: AsyncSession) -> list[VendorOut]:
    rows = (
        (
            await db.execute(
                select(Vendor)
                .where(
                    Vendor.vendor_type == VendorType.STUDENT_SHOP.value,
                    Vendor.approval_status == ApprovalStatus.PENDING_REVIEW.value,
                )
                .order_by(Vendor.created_at.asc())
            )
        )
        .scalars()
        .all()
    )
    return await hydrate_vendors_out(db, list(rows))


async def review_student_shop(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: AdminReviewShopRequest,
    admin: CurrentUser,
) -> VendorOut:
    shop = await db.get(Vendor, vendor_id)
    if shop is None or shop.vendor_type != VendorType.STUDENT_SHOP.value:
        raise NotFoundError(message="Không tìm thấy hồ sơ Shop Sinh viên", code="SHOP_NOT_FOUND")

    shop.approval_status = payload.approval_status.value
    shop.approval_note = payload.approval_note
    if payload.commission_rate is not None:
        shop.current_commission_rate = payload.commission_rate

    if payload.approval_status == ApprovalStatus.APPROVED:
        shop.vendor_status = VendorStatus.OPEN.value
        owner = await db.get(User, shop.owner_user_id)
        if owner is not None and owner.role == UserRole.CUSTOMER.value:
            owner.role = UserRole.VENDOR.value
    else:
        shop.vendor_status = VendorStatus.PAUSED.value

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="STUDENT_SHOP_REVIEWED",
        target_table="vendors",
        target_id=shop.id,
        payload_json={
            "approval_status": shop.approval_status,
            "commission_rate": shop.current_commission_rate,
            "note": payload.approval_note,
        },
    )
    await db.commit()
    await db.refresh(shop)
    return await hydrate_vendor_out(db, shop)


async def list_pending_student_products(db: AsyncSession) -> list[ProductOut]:
    rows = (
        (
            await db.execute(
                select(Product)
                .where(Product.moderation_status == ApprovalStatus.PENDING_REVIEW.value)
                .order_by(Product.created_at.asc())
            )
        )
        .scalars()
        .all()
    )
    return [ProductOut.model_validate(r) for r in rows]


async def moderate_student_product(
    db: AsyncSession,
    product_id: uuid.UUID,
    payload: AdminModerateProductRequest,
    admin: CurrentUser,
) -> ProductOut:
    product = await db.get(Product, product_id)
    if product is None:
        raise NotFoundError(message="Không tìm thấy sản phẩm cần duyệt", code="PRODUCT_NOT_FOUND")

    product.moderation_status = payload.moderation_status.value
    product.moderation_note = payload.moderation_note
    product.is_active = payload.moderation_status == ApprovalStatus.APPROVED

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="STUDENT_PRODUCT_MODERATED",
        target_table="products",
        target_id=product.id,
        payload_json={
            "moderation_status": product.moderation_status,
            "note": payload.moderation_note,
        },
    )
    await db.commit()
    await db.refresh(product)
    return ProductOut.model_validate(product)
