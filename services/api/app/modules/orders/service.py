"""Nghiệp vụ Đơn hàng đa nguồn: tách vendor_orders, tem 4 ô, Hybrid confirm & bồi hoàn."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.config import get_settings
from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.core.events import OPS_LIVE_CHANNEL, event_bus
from app.core.feature_flags import ensure_feature_enabled
from app.core.rbac import CurrentUser, UserRole
from app.core.telegram import send_telegram_alert
from app.modules.allocation.models import DeliverySlot, PickupStation, StationStatus
from app.modules.allocation.service import get_fee_rules_for_slot
from app.modules.auth.models import User
from app.modules.campuses.models import Campus, CampusStatus, PickupLocation
from app.modules.catalog.models import Product, ProductSourceType
from app.modules.inventory.models import InventoryItem, SlotItemCap
from app.modules.orders.models import (
    DeliveryMode,
    Order,
    OrderItem,
    OrderStatus,
    PaymentMethod,
    PaymentRecipientType,
    PaymentStatus,
    VendorOrder,
    VendorPrepStatus,
)
from app.modules.orders.schemas import (
    CreateOrderRequest,
    OrderItemOut,
    OrderOut,
    PaperLabelOut,
    ShortageReportRequest,
    VendorOrderFeedItemOut,
    VendorOrderOut,
)
from app.modules.payments.models import Payment, PaymentProvider
from app.modules.promotions.schemas import ApplyPromotionRequest
from app.modules.promotions.service import evaluate_promotion, redeem_promotion
from app.modules.vendors.models import Vendor, VendorConfirmationMode, VendorStatus, VendorType
from app.modules.vendors.service import ensure_vendor_account_active


def _build_paper_labels(
    *,
    campus_short_code: str,
    room_code: str,
    order_short_code: str,
    package_count: int,
) -> list[PaperLabelOut]:
    """Sinh khung Tem giấy 4 ô chuẩn Privacy-by-Design (không bao giờ có MSSV/SĐT/tên)."""
    return [
        PaperLabelOut(
            campus_short_code=campus_short_code,
            room_code=room_code,
            order_short_code=order_short_code,
            package_index=idx,
            package_total=package_count,
        )
        for idx in range(1, package_count + 1)
    ]


async def _hydrate_order(db: AsyncSession, order: Order) -> OrderOut:
    campus = await db.get(Campus, order.campus_id)
    campus_code = campus.short_code if campus else "3"

    room_code = "TRAM"
    if order.fallback_location_id is not None:
        loc = await db.get(PickupLocation, order.fallback_location_id)
        if loc is not None:
            room_code = loc.room_code

    v_orders = (
        (await db.execute(select(VendorOrder).where(VendorOrder.order_id == order.id)))
        .scalars()
        .all()
    )

    vo_outs: list[VendorOrderOut] = []
    for vo in v_orders:
        items = (
            (await db.execute(select(OrderItem).where(OrderItem.vendor_order_id == vo.id)))
            .scalars()
            .all()
        )
        vo_outs.append(
            VendorOrderOut(
                id=vo.id,
                order_id=vo.order_id,
                vendor_id=vo.vendor_id,
                short_code=vo.short_code,
                package_count=vo.package_count,
                subtotal=vo.subtotal,
                commission_rate_snapshot=vo.commission_rate_snapshot,
                commission_amount=vo.commission_amount,
                net_vendor_amount=vo.net_vendor_amount,
                payment_recipient_type=PaymentRecipientType(vo.payment_recipient_type),
                confirm_mode=VendorConfirmationMode(vo.confirm_mode) if vo.confirm_mode else None,
                confirmed_by=vo.confirmed_by,
                confirmed_at=vo.confirmed_at,
                prep_status=VendorPrepStatus(vo.prep_status),
                fulfillment_mode=vo.fulfillment_mode,
                seller_handed_over_at=vo.seller_handed_over_at,
                buyer_confirmed_at=vo.buyer_confirmed_at,
                paper_labels=_build_paper_labels(
                    campus_short_code=campus_code,
                    room_code=room_code,
                    order_short_code=vo.short_code,
                    package_count=vo.package_count,
                ),
                items=[OrderItemOut.model_validate(i) for i in items],
            )
        )

    payment = (
        await db.execute(
            select(Payment).where(Payment.order_id == order.id).order_by(Payment.created_at.desc())
        )
    ).scalar_one_or_none()

    return OrderOut(
        id=order.id,
        short_code=order.short_code,
        customer_id=order.customer_id,
        delivery_mode=DeliveryMode(order.delivery_mode),
        campus_id=order.campus_id,
        station_id=order.station_id,
        fallback_location_id=order.fallback_location_id,
        allow_fallback_drop=order.allow_fallback_drop,
        slot_id=order.slot_id,
        service_date=order.service_date,
        items_subtotal=order.items_subtotal,
        discount_amount=order.discount_amount,
        promotion_code=order.promotion_code,
        shipping_fee=order.shipping_fee,
        total_amount=order.total_amount,
        payment_method=PaymentMethod(order.payment_method),
        payment_status=PaymentStatus(order.payment_status),
        order_status=OrderStatus(order.order_status),
        payment_id=payment.id if payment else None,
        transfer_content=payment.transfer_content if payment else None,
        payment_expires_at=order.payment_expires_at,
        customer_phone_snapshot=order.customer_phone_snapshot,
        vendor_orders=vo_outs,
        created_at=order.created_at,
    )


async def create_order(
    db: AsyncSession, payload: CreateOrderRequest, customer: CurrentUser
) -> OrderOut:
    """Tạo đơn đa nguồn: idempotent, giữ kho nguyên tử, tách vendor_orders & khởi tạo Payment."""
    # 1. Idempotency check chống double-submit
    existing = (
        await db.execute(select(Order).where(Order.idempotency_key == payload.idempotency_key))
    ).scalar_one_or_none()
    if existing is not None:
        if existing.customer_id != customer.id:
            raise ConflictError(
                message="Idempotency key đã được sử dụng bởi giao dịch khác",
                code="IDEMPOTENCY_CONFLICT",
            )
        return await _hydrate_order(db, existing)

    service_date = payload.service_date or datetime.now(UTC).date()

    # 1b. Kiểm tra khóa mềm Feature Flags trước khi giữ tồn kho / tạo đơn
    if payload.delivery_mode == DeliveryMode.EXPRESS:
        await ensure_feature_enabled(
            db,
            "enable_express_delivery",
            "Tính năng Giao liền (EXPRESS) hiện đang tạm tắt.",
        )
    if payload.delivery_mode == DeliveryMode.CAMPUS_MEETUP:
        await ensure_feature_enabled(
            db,
            "enable_student_shop",
            "Tính năng Tự giao sân trường (Shop Sinh viên) hiện đang tạm tắt.",
        )
    if payload.promotion_code:
        await ensure_feature_enabled(
            db,
            "enable_promotions",
            "Tính năng Mã giảm giá & Khuyến mãi hiện đang tạm tắt.",
        )

    # 2. Kiểm tra cơ sở (lớp 1), đợt giao, trạm & chế độ giao
    campus = await db.get(Campus, payload.campus_id)
    if campus is None:
        raise NotFoundError(message="Không tìm thấy cơ sở nhận hàng", code="CAMPUS_NOT_FOUND")
    if campus.status != CampusStatus.ACTIVE.value:
        raise BadRequestError(
            message=f"Cơ sở {campus.short_code} hiện đang tạm khóa ({campus.status})",
            code="CAMPUS_NOT_ACTIVE",
        )

    slot = await db.get(DeliverySlot, payload.slot_id)
    if slot is None or not slot.is_active:
        raise NotFoundError(message="Đợt giao hàng không tồn tại hoặc đã tắt", code="SLOT_INVALID")

    fee_rules = await get_fee_rules_for_slot(db, payload.slot_id, service_date)
    if payload.delivery_mode == DeliveryMode.EXPRESS and not fee_rules.express_enabled:
        raise BadRequestError(
            message="Giao liền (EXPRESS) đang tạm khóa trong giai đoạn thử nghiệm",
            code="EXPRESS_DISABLED",
        )

    if payload.station_id is not None:
        station = await db.get(PickupStation, payload.station_id)
        if station is None or station.status != StationStatus.OPEN.value:
            raise BadRequestError(
                message="Trạm nhận hàng không tồn tại hoặc đang tạm đóng",
                code="STATION_UNAVAILABLE",
            )

    if payload.fallback_location_id is not None:
        loc = await db.get(PickupLocation, payload.fallback_location_id)
        if loc is None or loc.campus_id != campus.id or not loc.delivery_enabled:
            raise BadRequestError(
                message="Phòng dự phòng không hợp lệ hoặc đang khóa giao hàng",
                code="FALLBACK_LOCATION_INVALID",
            )

    # 3. Nạp sản phẩm & kiểm tra trạng thái quán (lớp 2) + giữ chỗ nguyên tử
    grouped_items: dict[uuid.UUID, list[tuple[Product, int, str | None]]] = defaultdict(list)
    vendors_cache: dict[uuid.UUID, Vendor] = {}
    source_types_seen: set[ProductSourceType] = set()
    category_ids_seen: set[uuid.UUID] = set()
    product_ids_seen: set[uuid.UUID] = set()
    items_subtotal = 0

    for item_in in payload.items:
        product = await db.get(Product, item_in.product_id)
        if product is None or not product.is_active or product.moderation_status != "APPROVED":
            raise NotFoundError(
                message=f"Sản phẩm {item_in.product_id} không tồn tại hoặc chưa được duyệt bán",
                code="PRODUCT_UNAVAILABLE",
            )
        vendor = vendors_cache.get(product.vendor_id)
        if vendor is None:
            vendor = await db.get(Vendor, product.vendor_id)
            if vendor is None:
                raise NotFoundError(message="Không tìm thấy nhà bán", code="VENDOR_NOT_FOUND")
            if vendor.approval_status != "APPROVED":
                raise BadRequestError(
                    message=f"Gian hàng '{vendor.name}' chưa được duyệt hoạt động",
                    code="VENDOR_NOT_APPROVED",
                )
            if vendor.vendor_status != VendorStatus.OPEN.value:
                raise BadRequestError(
                    message=f"Quán '{vendor.name}' hiện đang {vendor.vendor_status}",
                    code="VENDOR_NOT_OPEN",
                )
            vendors_cache[vendor.id] = vendor

        if (
            vendor.vendor_type == VendorType.STUDENT_SHOP.value
            or product.source_type == ProductSourceType.STUDENT_SHOP.value
        ):
            await ensure_feature_enabled(
                db,
                "enable_student_shop",
                "Tính năng Shop Sinh viên LHU hiện đang tạm tắt.",
            )

        # Giữ chỗ tồn kho / suất đợt nguyên tử
        if product.source_type == ProductSourceType.LHU_RETAIL.value:
            res = await db.execute(
                update(InventoryItem)
                .where(
                    InventoryItem.product_id == product.id,
                    (InventoryItem.stock_qty - InventoryItem.held_qty) >= item_in.qty,
                )
                .values(held_qty=InventoryItem.held_qty + item_in.qty)
            )
            if res.rowcount == 0:
                raise ConflictError(
                    message=f"Sản phẩm '{product.name}' không đủ tồn kho",
                    code="OUT_OF_STOCK",
                )
        elif product.source_type == ProductSourceType.STUDENT_SHOP.value:
            if product.stock_qty_simple is not None:
                res = await db.execute(
                    update(Product)
                    .where(
                        Product.id == product.id,
                        Product.stock_qty_simple >= item_in.qty,
                    )
                    .values(stock_qty_simple=Product.stock_qty_simple - item_in.qty)
                )
                if res.rowcount == 0:
                    raise ConflictError(
                        message=f"Sản phẩm Shop SV '{product.name}' đã hết hàng",
                        code="OUT_OF_STOCK",
                    )
        else:
            cap = (
                await db.execute(
                    select(SlotItemCap).where(
                        SlotItemCap.slot_id == payload.slot_id,
                        SlotItemCap.service_date == service_date,
                        SlotItemCap.product_id == product.id,
                    )
                )
            ).scalar_one_or_none()
            if cap is not None:
                res = await db.execute(
                    update(SlotItemCap)
                    .where(
                        SlotItemCap.id == cap.id,
                        (
                            SlotItemCap.max_portions
                            - SlotItemCap.sold_portions
                            - SlotItemCap.held_portions
                        )
                        >= item_in.qty,
                    )
                    .values(held_portions=SlotItemCap.held_portions + item_in.qty)
                )
                if res.rowcount == 0:
                    raise ConflictError(
                        message=f"Món '{product.name}' đã hết suất trong đợt này",
                        code="SLOT_CAP_EXCEEDED",
                    )

        grouped_items[vendor.id].append((product, item_in.qty, item_in.customer_note))
        source_types_seen.add(ProductSourceType(product.source_type))
        category_ids_seen.add(product.category_id)
        product_ids_seen.add(product.id)
        items_subtotal += product.base_price * item_in.qty

    # 4. Tính phí ship: CAMPUS_MEETUP (SV tự giao) = 0đ; BATCH = 3k nguồn đầu + 3k mỗi quán thêm
    vendor_count = len(grouped_items)
    is_campus_meetup = payload.delivery_mode == DeliveryMode.CAMPUS_MEETUP
    if is_campus_meetup:
        for v in vendors_cache.values():
            if "CAMPUS_MEETUP" not in (v.supported_fulfillment or []):
                raise BadRequestError(
                    message=f"Gian hàng '{v.name}' không hỗ trợ tự giao trong sân trường",
                    code="MEETUP_NOT_SUPPORTED",
                )
        shipping_fee = 0
    else:
        shipping_fee = fee_rules.batch_base_fee_vnd + max(0, vendor_count - 1) * (
            fee_rules.batch_different_vendor_extra_vnd
        )

    # 5. Áp mã giảm giá nếu có
    discount_amount = 0
    applied_promo_id: uuid.UUID | None = None
    applied_promo_code: str | None = None
    if payload.promotion_code:
        promo_res, promo_obj = await evaluate_promotion(
            db,
            user_id=customer.id,
            payload=ApplyPromotionRequest(
                code=payload.promotion_code,
                subtotal_vnd=items_subtotal,
                source_types=list(source_types_seen),
                category_ids=list(category_ids_seen),
                product_ids=list(product_ids_seen),
            ),
        )
        if not promo_res.applied or promo_obj is None:
            raise BadRequestError(
                message=promo_res.reason or "Mã giảm giá không hợp lệ",
                code="PROMOTION_INVALID",
            )
        discount_amount = promo_res.discount_vnd
        applied_promo_id = promo_obj.id
        applied_promo_code = promo_obj.code

    total_amount = max(0, items_subtotal - discount_amount) + shipping_fee

    # 6. Sinh mã đơn ngắn 3 chữ số trong đợt (001..999)
    existing_count = (
        await db.execute(
            select(func.count(Order.id)).where(
                Order.slot_id == payload.slot_id,
                Order.service_date == service_date,
            )
        )
    ).scalar_one()
    short_code = f"{(int(existing_count) % 999) + 1:03d}"

    cfg = get_settings()
    is_cod = payload.payment_method == PaymentMethod.COD
    payment_expires_at = (
        None
        if is_cod
        else datetime.now(UTC) + timedelta(minutes=cfg.VIETQR_PAYMENT_TIMEOUT_MINUTES)
    )
    customer_user = await db.get(User, customer.id)
    order = Order(
        idempotency_key=payload.idempotency_key,
        short_code=short_code,
        customer_id=customer.id,
        delivery_mode=payload.delivery_mode.value,
        campus_id=payload.campus_id,
        station_id=payload.station_id,
        fallback_location_id=payload.fallback_location_id,
        allow_fallback_drop=payload.allow_fallback_drop,
        slot_id=payload.slot_id,
        service_date=service_date,
        items_subtotal=items_subtotal,
        discount_amount=discount_amount,
        promotion_code=applied_promo_code,
        shipping_fee=shipping_fee,
        total_amount=total_amount,
        payment_method=payload.payment_method.value,
        payment_status=PaymentStatus.PENDING.value,
        order_status=(OrderStatus.CONFIRMED.value if is_cod else OrderStatus.PENDING_PAYMENT.value),
        payment_expires_at=payment_expires_at,
        customer_phone_snapshot=customer_user.phone if customer_user else None,
    )
    db.add(order)
    await db.flush()

    if applied_promo_id is not None:
        await redeem_promotion(
            db,
            promotion_id=applied_promo_id,
            user_id=customer.id,
            discount_vnd=discount_amount,
            order_id=order.id,
        )

    # 7. Tách vendor_orders kèm snapshot hoa hồng 5% (hoặc 0% với Kho LHU)
    for vendor_id, entries in grouped_items.items():
        vendor = vendors_cache[vendor_id]
        vo_subtotal = sum(p.base_price * q for p, q, _ in entries)
        rate_snapshot = float(vendor.current_commission_rate)
        commission_amount = round(vo_subtotal * rate_snapshot)
        net_vendor_amount = max(0, vo_subtotal - commission_amount)

        vo = VendorOrder(
            order_id=order.id,
            vendor_id=vendor_id,
            short_code=short_code,
            package_count=1,
            subtotal=vo_subtotal,
            commission_rate_snapshot=rate_snapshot,
            commission_amount=commission_amount,
            net_vendor_amount=net_vendor_amount,
            payment_recipient_type=PaymentRecipientType.PLATFORM.value,
            prep_status=VendorPrepStatus.PENDING.value,
            fulfillment_mode="CAMPUS_MEETUP" if is_campus_meetup else "STATION_BATCH",
        )
        db.add(vo)
        await db.flush()

        for product, qty, note in entries:
            db.add(
                OrderItem(
                    vendor_order_id=vo.id,
                    product_id=product.id,
                    product_name=product.name,
                    qty=qty,
                    unit_price=product.base_price,
                    capacity_units_total=product.capacity_units * qty,
                    customer_note=note,
                )
            )

    # 8. Khởi tạo bản ghi Payment (VietQR/SePay Sandbox hoặc COD tại trạm)
    cfg = get_settings()
    if is_cod:
        provider = PaymentProvider.COD_STATION.value
    elif cfg.APP_MODE == "LIVE":
        provider = PaymentProvider.SEPAY_LIVE.value
    else:
        provider = PaymentProvider.SEPAY_SANDBOX.value

    transfer_content = f"LHUMM{short_code}{order.id.hex[:6].upper()}"
    db.add(
        Payment(
            order_id=order.id,
            provider=provider,
            transfer_content=transfer_content,
            amount=total_amount,
            status=PaymentStatus.PENDING.value,
        )
    )

    await record_audit_log(
        db,
        actor_id=customer.id,
        actor_role=customer.role.value,
        action="ORDER_CREATED",
        target_table="orders",
        target_id=order.id,
        payload_json={
            "short_code": short_code,
            "vendor_count": vendor_count,
            "total_amount": total_amount,
            "payment_method": order.payment_method,
        },
    )
    await db.commit()
    await db.refresh(order)

    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "ORDER_CREATED",
        {
            "order_id": str(order.id),
            "short_code": order.short_code,
            "total_amount": order.total_amount,
            "payment_method": order.payment_method,
            "order_status": order.order_status,
        },
    )
    if cfg.APP_ENV != "test":
        await send_telegram_alert(
            f"Đơn mới #{order.short_code}",
            (
                f"Tổng tiền: <b>{order.total_amount:,}đ</b> · "
                f"Thanh toán: <code>{order.payment_method}</code>"
            ),
            severity="INFO",
            settings=cfg,
        )

    return await _hydrate_order(db, order)


async def list_orders(db: AsyncSession, actor: CurrentUser) -> list[OrderOut]:
    stmt = select(Order).order_by(Order.created_at.desc())
    if actor.role != UserRole.ADMIN:
        stmt = stmt.where(Order.customer_id == actor.id)
    rows = (await db.execute(stmt)).scalars().all()
    return [await _hydrate_order(db, o) for o in rows]


async def get_order(db: AsyncSession, order_id: uuid.UUID, actor: CurrentUser) -> OrderOut:
    order = await db.get(Order, order_id)
    if order is None:
        raise NotFoundError(message="Không tìm thấy đơn hàng", code="ORDER_NOT_FOUND")
    if actor.role != UserRole.ADMIN and order.customer_id != actor.id:
        raise ForbiddenError(message="Bạn không có quyền xem đơn hàng này", code="ORDER_FORBIDDEN")
    return await _hydrate_order(db, order)


async def list_my_vendor_orders(
    db: AsyncSession,
    actor: CurrentUser,
    *,
    vendor_id: uuid.UUID | None = None,
) -> list[VendorOrderFeedItemOut]:
    """Lấy danh sách đơn bếp của Quán đối tác (chỉ trả đúng quán thuộc sở hữu VENDOR)."""
    await ensure_vendor_account_active(db, actor)

    vendor_stmt = select(Vendor)
    if actor.role == UserRole.VENDOR:
        vendor_stmt = vendor_stmt.where(Vendor.owner_user_id == actor.id)
    if vendor_id is not None:
        vendor_stmt = vendor_stmt.where(Vendor.id == vendor_id)

    vendors = (await db.execute(vendor_stmt)).scalars().all()
    if not vendors:
        return []

    vendors_by_id = {v.id: v for v in vendors}
    stmt = (
        select(VendorOrder, Order)
        .join(Order, Order.id == VendorOrder.order_id)
        .where(VendorOrder.vendor_id.in_(list(vendors_by_id.keys())))
        .order_by(Order.created_at.desc())
        .limit(100)
    )
    rows = (await db.execute(stmt)).all()
    if not rows:
        return []

    campus_ids = {order.campus_id for _, order in rows}
    loc_ids = {order.fallback_location_id for _, order in rows if order.fallback_location_id}
    slot_ids = {order.slot_id for _, order in rows}
    vo_ids = [vo.id for vo, _ in rows]

    campuses = (
        (await db.execute(select(Campus).where(Campus.id.in_(campus_ids)))).scalars().all()
        if campus_ids
        else []
    )
    campus_by_id = {c.id: c for c in campuses}

    locs = (
        (await db.execute(select(PickupLocation).where(PickupLocation.id.in_(loc_ids))))
        .scalars()
        .all()
        if loc_ids
        else []
    )
    loc_by_id = {loc.id: loc for loc in locs}

    slots = (
        (await db.execute(select(DeliverySlot).where(DeliverySlot.id.in_(slot_ids))))
        .scalars()
        .all()
        if slot_ids
        else []
    )
    slot_by_id = {s.id: s for s in slots}

    all_items = (
        (await db.execute(select(OrderItem).where(OrderItem.vendor_order_id.in_(vo_ids))))
        .scalars()
        .all()
    )
    items_by_vo: dict[uuid.UUID, list[OrderItem]] = defaultdict(list)
    for item in all_items:
        items_by_vo[item.vendor_order_id].append(item)

    feed: list[VendorOrderFeedItemOut] = []
    for vo, order in rows:
        campus = campus_by_id.get(order.campus_id)
        campus_code = campus.short_code if campus else "3"
        loc = loc_by_id.get(order.fallback_location_id) if order.fallback_location_id else None
        room_code = loc.room_code if loc else "TRAM"
        slot = slot_by_id.get(order.slot_id)
        vendor = vendors_by_id[vo.vendor_id]
        feed.append(
            VendorOrderFeedItemOut(
                id=vo.id,
                order_id=vo.order_id,
                vendor_id=vo.vendor_id,
                short_code=vo.short_code,
                package_count=vo.package_count,
                subtotal=vo.subtotal,
                commission_rate_snapshot=vo.commission_rate_snapshot,
                commission_amount=vo.commission_amount,
                net_vendor_amount=vo.net_vendor_amount,
                payment_recipient_type=PaymentRecipientType(vo.payment_recipient_type),
                confirm_mode=VendorConfirmationMode(vo.confirm_mode) if vo.confirm_mode else None,
                confirmed_by=vo.confirmed_by,
                confirmed_at=vo.confirmed_at,
                prep_status=VendorPrepStatus(vo.prep_status),
                fulfillment_mode=vo.fulfillment_mode,
                seller_handed_over_at=vo.seller_handed_over_at,
                buyer_confirmed_at=vo.buyer_confirmed_at,
                paper_labels=_build_paper_labels(
                    campus_short_code=campus_code,
                    room_code=room_code,
                    order_short_code=vo.short_code,
                    package_count=vo.package_count,
                ),
                items=[OrderItemOut.model_validate(i) for i in items_by_vo.get(vo.id, [])],
                created_at=order.created_at,
                slot_id=order.slot_id,
                slot_label=slot.label if slot else None,
                collect_start_at=slot.collect_start_at if slot else None,
                order_status=OrderStatus(order.order_status),
                payment_status=PaymentStatus(order.payment_status),
                vendor_short_name=vendor.short_name,
            )
        )
    return feed


async def confirm_vendor_order(
    db: AsyncSession, vendor_order_id: uuid.UUID, actor: CurrentUser
) -> VendorOrderOut:
    """Xác nhận đơn Hybrid (Quán tự bấm hoặc Admin tiếp quản) — khóa chống xác nhận trùng."""
    await ensure_vendor_account_active(db, actor)
    vo = await db.get(VendorOrder, vendor_order_id)
    if vo is None:
        raise NotFoundError(message="Không tìm thấy đơn quán", code="VENDOR_ORDER_NOT_FOUND")

    vendor = await db.get(Vendor, vo.vendor_id)
    assert vendor is not None
    if actor.role == UserRole.VENDOR and vendor.owner_user_id != actor.id:
        raise ForbiddenError(
            message="Bạn chỉ được xác nhận đơn của quán mình",
            code="VENDOR_ORDER_FORBIDDEN",
        )

    confirm_mode = (
        VendorConfirmationMode.LHU_ASSISTED.value
        if actor.role == UserRole.ADMIN
        else VendorConfirmationMode.SELF_MANAGED.value
    )
    now = datetime.now(UTC)

    res = await db.execute(
        update(VendorOrder)
        .where(
            VendorOrder.id == vendor_order_id,
            VendorOrder.confirmed_at.is_(None),
            VendorOrder.prep_status == VendorPrepStatus.PENDING.value,
        )
        .values(
            confirm_mode=confirm_mode,
            confirmed_by=actor.id,
            confirmed_at=now,
            prep_status=VendorPrepStatus.ACCEPTED.value,
        )
    )
    if res.rowcount == 0:
        raise ConflictError(
            message="Đơn quán này đã được xác nhận trước đó (chống xác nhận trùng)",
            code="ALREADY_CONFIRMED",
        )

    order = await db.get(Order, vo.order_id)
    if order is not None and order.order_status == OrderStatus.CONFIRMED.value:
        order.order_status = OrderStatus.PREPARING.value

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="VENDOR_ORDER_CONFIRMED",
        target_table="vendor_orders",
        target_id=vendor_order_id,
        payload_json={"confirm_mode": confirm_mode},
    )
    await db.commit()
    assert order is not None
    hydrated = await _hydrate_order(db, order)
    return next(v for v in hydrated.vendor_orders if v.id == vendor_order_id)


async def mark_vendor_order_ready(
    db: AsyncSession, vendor_order_id: uuid.UUID, actor: CurrentUser
) -> VendorOrderOut:
    await ensure_vendor_account_active(db, actor)
    vo = await db.get(VendorOrder, vendor_order_id)
    if vo is None:
        raise NotFoundError(message="Không tìm thấy đơn quán", code="VENDOR_ORDER_NOT_FOUND")
    vendor = await db.get(Vendor, vo.vendor_id)
    assert vendor is not None
    if actor.role == UserRole.VENDOR and vendor.owner_user_id != actor.id:
        raise ForbiddenError(message="Không có quyền thao tác đơn quán này", code="FORBIDDEN")
    if vo.prep_status != VendorPrepStatus.ACCEPTED.value:
        raise ConflictError(
            message="Chỉ có thể bấm Đã chuẩn bị xong khi đơn đang ở trạng thái ACCEPTED",
            code="INVALID_PREP_TRANSITION",
        )

    vo.prep_status = VendorPrepStatus.READY.value
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="VENDOR_ORDER_READY",
        target_table="vendor_orders",
        target_id=vendor_order_id,
        payload_json={"prep_status": vo.prep_status},
    )
    await db.commit()
    order = await db.get(Order, vo.order_id)
    assert order is not None
    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "VENDOR_ORDER_READY",
        {
            "vendor_order_id": str(vo.id),
            "order_id": str(order.id),
            "vendor_id": str(vo.vendor_id),
            "short_code": vo.short_code,
        },
    )
    hydrated = await _hydrate_order(db, order)
    return next(v for v in hydrated.vendor_orders if v.id == vendor_order_id)


async def report_item_shortage(
    db: AsyncSession,
    order_item_id: uuid.UUID,
    payload: ShortageReportRequest,
    actor: CurrentUser,
) -> OrderItemOut:
    await ensure_vendor_account_active(db, actor)
    item = await db.get(OrderItem, order_item_id)
    if item is None:
        raise NotFoundError(message="Không tìm thấy dòng món", code="ORDER_ITEM_NOT_FOUND")
    if payload.missing_qty > item.qty:
        raise BadRequestError(
            message="Số lượng thiếu không được lớn hơn số lượng đặt",
            code="INVALID_MISSING_QTY",
        )

    vo = await db.get(VendorOrder, item.vendor_order_id)
    assert vo is not None
    if actor.role == UserRole.VENDOR:
        vendor = await db.get(Vendor, vo.vendor_id)
        if vendor is None or vendor.owner_user_id != actor.id:
            raise ForbiddenError(
                message="Bạn chỉ được báo thiếu món của quán mình",
                code="VENDOR_ORDER_FORBIDDEN",
            )
    item.missing_qty = payload.missing_qty
    item.compensation_choice = payload.compensation_choice.value
    vo.prep_status = VendorPrepStatus.SHORTAGE.value

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="ORDER_ITEM_SHORTAGE_REPORTED",
        target_table="order_items",
        target_id=item.id,
        payload_json={
            "missing_qty": payload.missing_qty,
            "compensation_choice": payload.compensation_choice.value,
        },
    )
    await db.commit()
    await db.refresh(item)
    return OrderItemOut.model_validate(item)


async def mark_meetup_handover(
    db: AsyncSession, vendor_order_id: uuid.UUID, actor: CurrentUser
) -> VendorOrderOut:
    """Người bán (Shop Sinh viên) xác nhận đã trao hàng trực tiếp trong sân trường."""
    vo = await db.get(VendorOrder, vendor_order_id)
    if vo is None:
        raise NotFoundError(message="Không tìm thấy đơn quán", code="VENDOR_ORDER_NOT_FOUND")
    if vo.fulfillment_mode != "CAMPUS_MEETUP":
        raise BadRequestError(
            message="Chỉ đơn tự giao trong sân trường (CAMPUS_MEETUP) mới dùng xác nhận 2 chiều",
            code="NOT_MEETUP_ORDER",
        )
    vendor = await db.get(Vendor, vo.vendor_id)
    assert vendor is not None
    if actor.role != UserRole.ADMIN and vendor.owner_user_id != actor.id:
        raise ForbiddenError(message="Không có quyền thao tác đơn của shop khác", code="FORBIDDEN")

    vo.seller_handed_over_at = datetime.now(UTC)
    vo.prep_status = VendorPrepStatus.READY.value
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="MEETUP_SELLER_HANDED_OVER",
        target_table="vendor_orders",
        target_id=vo.id,
        payload_json={"short_code": vo.short_code},
    )
    await db.commit()
    order = await db.get(Order, vo.order_id)
    assert order is not None
    hydrated = await _hydrate_order(db, order)
    return next(v for v in hydrated.vendor_orders if v.id == vendor_order_id)


async def confirm_meetup_received(
    db: AsyncSession, vendor_order_id: uuid.UUID, actor: CurrentUser
) -> VendorOrderOut:
    """Người mua xác nhận đã nhận hàng trực tiếp -> hoàn tất đơn & mở khóa tiền đối soát."""
    vo = await db.get(VendorOrder, vendor_order_id)
    if vo is None:
        raise NotFoundError(message="Không tìm thấy đơn quán", code="VENDOR_ORDER_NOT_FOUND")
    if vo.fulfillment_mode != "CAMPUS_MEETUP":
        raise BadRequestError(
            message="Chỉ đơn tự giao trong sân trường (CAMPUS_MEETUP) mới dùng xác nhận 2 chiều",
            code="NOT_MEETUP_ORDER",
        )
    order = await db.get(Order, vo.order_id)
    assert order is not None
    if actor.role != UserRole.ADMIN and order.customer_id != actor.id:
        raise ForbiddenError(
            message="Chỉ người đặt đơn mới được xác nhận đã nhận", code="FORBIDDEN"
        )

    now = datetime.now(UTC)
    vo.buyer_confirmed_at = now
    if vo.seller_handed_over_at is None:
        vo.seller_handed_over_at = now
    vo.prep_status = VendorPrepStatus.READY.value

    # Kiểm tra toàn bộ vendor_orders trong đơn đã xác nhận nhận hàng chưa -> chuyển COMPLETED
    all_vos = (
        (await db.execute(select(VendorOrder).where(VendorOrder.order_id == order.id)))
        .scalars()
        .all()
    )
    if all(v.buyer_confirmed_at is not None for v in all_vos):
        order.order_status = OrderStatus.COMPLETED.value
        if order.payment_method == PaymentMethod.COD.value:
            order.payment_status = PaymentStatus.PAID.value
            await db.execute(
                update(Payment)
                .where(Payment.order_id == order.id)
                .values(status=PaymentStatus.PAID.value, raw_verified_at=now)
            )

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="MEETUP_BUYER_CONFIRMED",
        target_table="vendor_orders",
        target_id=vo.id,
        payload_json={"order_status": order.order_status},
    )
    await db.commit()
    hydrated = await _hydrate_order(db, order)
    return next(v for v in hydrated.vendor_orders if v.id == vendor_order_id)
