"""Nghiệp vụ Payments: Webhook SePay idempotent, xác nhận COD & Đối soát 95/5 chống trả trùng."""

from __future__ import annotations

import secrets
import uuid
from collections import defaultdict
from datetime import UTC, datetime
from urllib.parse import urlencode

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.config import get_settings
from app.core.errors import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
)
from app.core.events import OPS_LIVE_CHANNEL, event_bus, payment_order_channel
from app.core.rbac import CurrentUser, UserRole
from app.core.telegram import send_telegram_alert
from app.modules.allocation.models import DeliverySlot
from app.modules.catalog.models import Product, ProductSourceType
from app.modules.inventory.models import InventoryItem, SlotItemCap
from app.modules.ops.models import WebhookLog, WebhookProcessStatus
from app.modules.orders.models import (
    Order,
    OrderItem,
    OrderStatus,
    PaymentStatus,
    VendorOrder,
)
from app.modules.payments.models import (
    Payment,
    PaymentProvider,
    PayoutStatus,
    SettlementBatch,
    SettlementBatchStatus,
    VendorSettlement,
)
from app.modules.payments.schemas import (
    CreateSettlementBatchRequest,
    OrderVietQrOut,
    PaymentOut,
    PayVendorSettlementRequest,
    SepayWebhookPayload,
    SepayWebhookResult,
    SettlementBatchOut,
    VendorSettlementOut,
)
from app.modules.vendors.models import Vendor, VendorType


async def _commit_order_holds(db: AsyncSession, order: Order) -> None:
    """Chốt trừ tồn kho SKU & chuyển suất giữ chỗ sang đã bán sau khi đơn được thanh toán."""
    v_orders = (
        (await db.execute(select(VendorOrder).where(VendorOrder.order_id == order.id)))
        .scalars()
        .all()
    )
    vo_ids = [vo.id for vo in v_orders]
    if not vo_ids:
        return

    items = (
        (await db.execute(select(OrderItem).where(OrderItem.vendor_order_id.in_(vo_ids))))
        .scalars()
        .all()
    )

    for item in items:
        product = await db.get(Product, item.product_id)
        if product is None:
            continue
        if product.source_type == ProductSourceType.LHU_RETAIL.value:
            await db.execute(
                update(InventoryItem)
                .where(
                    InventoryItem.product_id == product.id,
                    InventoryItem.held_qty >= item.qty,
                    InventoryItem.stock_qty >= item.qty,
                )
                .values(
                    held_qty=InventoryItem.held_qty - item.qty,
                    stock_qty=InventoryItem.stock_qty - item.qty,
                )
            )
        else:
            await db.execute(
                update(SlotItemCap)
                .where(
                    SlotItemCap.slot_id == order.slot_id,
                    SlotItemCap.service_date == order.service_date,
                    SlotItemCap.product_id == product.id,
                    SlotItemCap.held_portions >= item.qty,
                )
                .values(
                    held_portions=SlotItemCap.held_portions - item.qty,
                    sold_portions=SlotItemCap.sold_portions + item.qty,
                )
            )
        await db.execute(
            update(Product)
            .where(Product.id == product.id)
            .values(sold_today=Product.sold_today + item.qty)
        )


def _redact_headers(headers: dict[str, str] | None) -> dict[str, str]:
    if not headers:
        return {}
    redacted: dict[str, str] = {}
    for k, v in headers.items():
        lk = k.lower()
        if any(secret_key in lk for secret_key in ("secret", "authorization", "cookie", "token")):
            redacted[k] = "***REDACTED***"
        else:
            redacted[k] = v[:160]
    return redacted


async def get_order_vietqr(
    db: AsyncSession, order_id: uuid.UUID, actor: CurrentUser
) -> OrderVietQrOut:
    """Sinh thông tin & ảnh VietQR động chuẩn Napas kèm đếm ngược giữ suất 10 phút."""
    order = await db.get(Order, order_id)
    if order is None:
        raise NotFoundError(message="Không tìm thấy đơn hàng", code="ORDER_NOT_FOUND")
    if actor.role != UserRole.ADMIN and order.customer_id != actor.id:
        raise ForbiddenError(message="Bạn không có quyền xem mã QR đơn này", code="ORDER_FORBIDDEN")

    payment = (
        await db.execute(
            select(Payment).where(Payment.order_id == order.id).order_by(Payment.created_at.desc())
        )
    ).scalar_one_or_none()
    if payment is None:
        raise NotFoundError(message="Không tìm thấy giao dịch thanh toán", code="PAYMENT_NOT_FOUND")

    cfg = get_settings()
    bank_code = cfg.VIETQR_BANK_CODE.strip().upper() or "MB"
    bank_bin = cfg.VIETQR_BANK_BIN.strip() or "970422"
    account_no = cfg.VIETQR_ACCOUNT_NO.strip() or "0900000000"
    account_name = cfg.VIETQR_ACCOUNT_NAME.strip() or "LHU MINI MART"

    qs = urlencode(
        {
            "amount": payment.amount,
            "addInfo": payment.transfer_content,
            "accountName": account_name,
        }
    )
    qr_image_url = f"https://img.vietqr.io/image/{bank_code}-{account_no}-compact2.png?{qs}"
    deeplink_url = f"https://dl.vietqr.io/pay?app=mb&ba={account_no}@{bank_bin}&am={payment.amount}&tn={payment.transfer_content}"

    remaining = 0
    if order.payment_expires_at is not None and order.payment_status == PaymentStatus.PENDING.value:
        exp = (
            order.payment_expires_at
            if order.payment_expires_at.tzinfo is not None
            else order.payment_expires_at.replace(tzinfo=UTC)
        )
        remaining = max(0, int((exp - datetime.now(UTC)).total_seconds()))

    return OrderVietQrOut(
        order_id=order.id,
        short_code=order.short_code,
        payment_id=payment.id,
        bank_bin=bank_bin,
        bank_code=bank_code,
        account_no=account_no,
        account_name=account_name,
        amount=payment.amount,
        transfer_content=payment.transfer_content,
        qr_image_url=qr_image_url,
        deeplink_url=deeplink_url,
        payment_status=PaymentStatus(order.payment_status),
        order_status=order.order_status,
        expires_at=order.payment_expires_at,
        remaining_seconds=remaining,
    )


async def handle_sepay_webhook(
    db: AsyncSession,
    payload: SepayWebhookPayload,
    webhook_secret_header: str | None = None,
    *,
    raw_headers: dict[str, str] | None = None,
    skip_log_creation: bool = False,
) -> SepayWebhookResult:
    """Xử lý Webhook VietQR/SePay với khóa idempotent + nhật ký webhook_logs + bắn SSE live."""
    cfg = get_settings()
    sig_valid = True
    if cfg.SEPAY_WEBHOOK_SECRET:
        sig_valid = bool(
            webhook_secret_header
            and secrets.compare_digest(webhook_secret_header.strip(), cfg.SEPAY_WEBHOOK_SECRET)
        )

    log_row: WebhookLog | None = None
    if not skip_log_creation:
        log_row = WebhookLog(
            provider="SEPAY",
            external_tx_id=payload.external_tx_id.strip(),
            headers_redacted=_redact_headers(raw_headers),
            payload_json=payload.model_dump(mode="json"),
            signature_valid=sig_valid,
            process_status=WebhookProcessStatus.RECEIVED.value,
        )
        db.add(log_row)
        await db.flush()

    if not sig_valid:
        if log_row is not None:
            log_row.process_status = WebhookProcessStatus.FAILED.value
            log_row.error_detail = "INVALID_WEBHOOK_SECRET"
            await db.commit()
        raise UnauthorizedError(
            message="Chữ ký xác thực SePay Webhook không hợp lệ",
            code="INVALID_WEBHOOK_SECRET",
        )

    # 1. Idempotency check theo external_tx_id
    already = (
        await db.execute(
            select(Payment).where(Payment.external_tx_id == payload.external_tx_id.strip())
        )
    ).scalar_one_or_none()
    if already is not None:
        if log_row is not None:
            log_row.process_status = WebhookProcessStatus.DUPLICATE.value
            await db.commit()
        return SepayWebhookResult(
            processed=True,
            already_processed=True,
            payment_id=already.id,
            order_id=already.order_id,
            message="Giao dịch đã được ghi nhận trước đó (idempotent)",
        )

    # 2. Tìm bản ghi Payment đang PENDING khớp nội dung chuyển khoản
    pending_payments = (
        (
            await db.execute(
                select(Payment).where(
                    Payment.status == PaymentStatus.PENDING.value,
                    Payment.provider.in_(
                        [PaymentProvider.SEPAY_SANDBOX.value, PaymentProvider.SEPAY_LIVE.value]
                    ),
                )
            )
        )
        .scalars()
        .all()
    )

    normalized_content = payload.transfer_content.upper()
    matched = next(
        (p for p in pending_payments if p.transfer_content.upper() in normalized_content),
        None,
    )
    if matched is None:
        if log_row is not None:
            log_row.process_status = WebhookProcessStatus.FAILED.value
            log_row.error_detail = "PAYMENT_NOT_MATCHED"
            await db.commit()
        raise NotFoundError(
            message="Không tìm thấy giao dịch chờ thanh toán khớp nội dung chuyển khoản",
            code="PAYMENT_NOT_MATCHED",
        )

    if payload.transfer_amount < matched.amount:
        if log_row is not None:
            log_row.process_status = WebhookProcessStatus.FAILED.value
            log_row.error_detail = (
                f"INSUFFICIENT_TRANSFER_AMOUNT: "
                f"expected={matched.amount}, got={payload.transfer_amount}"
            )
            await db.commit()
        raise BadRequestError(
            message="Số tiền chuyển khoản nhỏ hơn tổng tiền đơn hàng",
            code="INSUFFICIENT_TRANSFER_AMOUNT",
            details={"expected": matched.amount, "received": payload.transfer_amount},
        )

    now = datetime.now(UTC)
    matched.external_tx_id = payload.external_tx_id.strip()
    matched.status = PaymentStatus.PAID.value
    matched.raw_verified_at = now

    order = await db.get(Order, matched.order_id)
    assert order is not None
    order.payment_status = PaymentStatus.PAID.value
    if order.order_status == OrderStatus.PENDING_PAYMENT.value:
        order.order_status = OrderStatus.CONFIRMED.value

    await _commit_order_holds(db, order)
    if log_row is not None:
        log_row.process_status = WebhookProcessStatus.PROCESSED.value

    await record_audit_log(
        db,
        actor_id=None,
        actor_role="SYSTEM_WEBHOOK",
        action="PAYMENT_VERIFIED_SEPAY",
        target_table="payments",
        target_id=matched.id,
        payload_json={
            "external_tx_id": matched.external_tx_id,
            "amount": payload.transfer_amount,
            "gateway_name": payload.gateway_name,
        },
    )
    await db.commit()

    # Bắn SSE realtime cho khách hàng (tự nổ confetti & mở vé B482) và Admin Command Center
    event_payload = {
        "order_id": str(order.id),
        "short_code": order.short_code,
        "payment_id": str(matched.id),
        "payment_status": order.payment_status,
        "order_status": order.order_status,
        "amount": payload.transfer_amount,
    }
    await event_bus.publish(payment_order_channel(str(order.id)), "PAYMENT_VERIFIED", event_payload)
    await event_bus.publish(OPS_LIVE_CHANNEL, "PAYMENT_VERIFIED", event_payload)

    if cfg.APP_ENV != "test":
        await send_telegram_alert(
            f"VietQR đã vào tiền — Đơn #{order.short_code}",
            (
                f"Số tiền: <b>{payload.transfer_amount:,}đ</b> · "
                f"TX: <code>{matched.external_tx_id}</code>"
            ),
            severity="SUCCESS",
            settings=cfg,
        )

    return SepayWebhookResult(
        processed=True,
        already_processed=False,
        payment_id=matched.id,
        order_id=order.id,
        message="Xác nhận thanh toán VietQR/SePay thành công",
    )


async def confirm_cod_payment(
    db: AsyncSession, payment_id: uuid.UUID, actor: CurrentUser
) -> PaymentOut:
    """Shipper / Admin xác nhận đã thu tiền mặt COD tại trạm nhận hàng."""
    payment = await db.get(Payment, payment_id)
    if payment is None:
        raise NotFoundError(message="Không tìm thấy giao dịch thanh toán", code="PAYMENT_NOT_FOUND")
    if payment.provider != PaymentProvider.COD_STATION.value:
        raise BadRequestError(
            message="Chỉ giao dịch COD_STATION mới xác nhận thu tiền mặt",
            code="NOT_COD_PAYMENT",
        )
    if payment.status == PaymentStatus.PAID.value:
        return PaymentOut.model_validate(payment)

    now = datetime.now(UTC)
    payment.status = PaymentStatus.PAID.value
    payment.raw_verified_at = now

    order = await db.get(Order, payment.order_id)
    if order is not None:
        order.payment_status = PaymentStatus.PAID.value
        await _commit_order_holds(db, order)

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PAYMENT_CONFIRMED_COD",
        target_table="payments",
        target_id=payment.id,
        payload_json={"amount": payment.amount},
    )
    await db.commit()
    await db.refresh(payment)
    return PaymentOut.model_validate(payment)


async def create_settlement_batch(
    db: AsyncSession, payload: CreateSettlementBatchRequest, admin: CurrentUser
) -> SettlementBatchOut:
    """Lập sổ đối soát 95%/5% cuối đợt cho Quán đối tác dựa trên commission_rate_snapshot."""
    slot = await db.get(DeliverySlot, payload.slot_id)
    if slot is None:
        raise NotFoundError(message="Không tìm thấy đợt giao hàng", code="SLOT_NOT_FOUND")

    existing = (
        await db.execute(
            select(SettlementBatch).where(
                SettlementBatch.slot_id == payload.slot_id,
                SettlementBatch.service_date == payload.service_date,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(
            message="Kỳ đối soát cho đợt và ngày này đã được lập",
            code="SETTLEMENT_BATCH_EXISTS",
        )

    safe_slot_code = "".join(ch for ch in slot.code.upper() if ch.isalnum())[:12] or "SLOT"
    batch_code = f"STL-{payload.service_date.strftime('%Y%m%d')}-{safe_slot_code}"
    batch = SettlementBatch(
        batch_code=batch_code,
        slot_id=payload.slot_id,
        service_date=payload.service_date,
        status=SettlementBatchStatus.READY_FOR_REVIEW.value,
    )
    db.add(batch)
    await db.flush()

    # Gom tất cả vendor_orders đã thanh toán trong đợt của các quán PARTNER
    orders = (
        (
            await db.execute(
                select(Order).where(
                    Order.slot_id == payload.slot_id,
                    Order.service_date == payload.service_date,
                    Order.payment_status == PaymentStatus.PAID.value,
                )
            )
        )
        .scalars()
        .all()
    )
    order_ids = [o.id for o in orders]

    totals: dict[uuid.UUID, dict[str, int]] = defaultdict(
        lambda: {"gross": 0, "commission": 0, "net": 0}
    )
    if order_ids:
        v_orders = (
            (await db.execute(select(VendorOrder).where(VendorOrder.order_id.in_(order_ids))))
            .scalars()
            .all()
        )
        for vo in v_orders:
            vendor = await db.get(Vendor, vo.vendor_id)
            if vendor is None or vendor.vendor_type not in (
                VendorType.PARTNER.value,
                VendorType.STUDENT_SHOP.value,
            ):
                continue
            totals[vo.vendor_id]["gross"] += vo.subtotal
            totals[vo.vendor_id]["commission"] += vo.commission_amount
            totals[vo.vendor_id]["net"] += vo.net_vendor_amount

    created_rows: list[VendorSettlement] = []
    for vendor_id, agg in totals.items():
        row = VendorSettlement(
            batch_id=batch.id,
            vendor_id=vendor_id,
            gross_completed_amount=agg["gross"],
            commission_deducted=agg["commission"],
            pending_dispute_amount=0,
            net_payable_amount=agg["net"],
            payout_status=PayoutStatus.UNPAID.value,
        )
        db.add(row)
        created_rows.append(row)

    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="SETTLEMENT_BATCH_CREATED",
        target_table="settlement_batches",
        target_id=batch.id,
        payload_json={"batch_code": batch_code, "vendor_count": len(created_rows)},
    )
    await db.commit()
    await db.refresh(batch)
    for row in created_rows:
        await db.refresh(row)

    return SettlementBatchOut(
        id=batch.id,
        batch_code=batch.batch_code,
        slot_id=batch.slot_id,
        service_date=batch.service_date,
        status=SettlementBatchStatus(batch.status),
        created_at=batch.created_at,
        vendor_settlements=[VendorSettlementOut.model_validate(r) for r in created_rows],
    )


async def approve_vendor_settlement(
    db: AsyncSession, settlement_id: uuid.UUID, admin: CurrentUser
) -> VendorSettlementOut:
    res = await db.execute(
        update(VendorSettlement)
        .where(
            VendorSettlement.id == settlement_id,
            VendorSettlement.payout_status == PayoutStatus.UNPAID.value,
        )
        .values(
            payout_status=PayoutStatus.APPROVED.value,
            approved_by=admin.id,
        )
    )
    if res.rowcount == 0:
        row = await db.get(VendorSettlement, settlement_id)
        if row is None:
            raise NotFoundError(
                message="Không tìm thấy sổ đối soát quán", code="SETTLEMENT_NOT_FOUND"
            )
        raise ConflictError(
            message=f"Sổ đối soát đang ở trạng thái {row.payout_status}, không thể duyệt lại",
            code="INVALID_SETTLEMENT_STATE",
        )

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_SETTLEMENT_APPROVED",
        target_table="vendor_settlements",
        target_id=settlement_id,
        payload_json={"payout_status": PayoutStatus.APPROVED.value},
    )
    await db.commit()
    row = await db.get(VendorSettlement, settlement_id)
    assert row is not None
    return VendorSettlementOut.model_validate(row)


async def pay_vendor_settlement(
    db: AsyncSession,
    settlement_id: uuid.UUID,
    payload: PayVendorSettlementRequest,
    admin: CurrentUser,
) -> VendorSettlementOut:
    """Chi trả đối soát cho quán — khóa nguyên tử chống chi trả 2 lần (idempotent)."""
    existing = await db.get(VendorSettlement, settlement_id)
    if existing is None:
        raise NotFoundError(message="Không tìm thấy sổ đối soát quán", code="SETTLEMENT_NOT_FOUND")

    # Nếu cùng payout_idempotency_key gọi lại -> trả kết quả cũ an toàn, không chi trả lần 2
    if (
        existing.payout_status == PayoutStatus.PAID.value
        and existing.payout_idempotency_key == payload.payout_idempotency_key
    ):
        return VendorSettlementOut.model_validate(existing)

    now = datetime.now(UTC)
    res = await db.execute(
        update(VendorSettlement)
        .where(
            VendorSettlement.id == settlement_id,
            VendorSettlement.payout_status == PayoutStatus.APPROVED.value,
        )
        .values(
            payout_status=PayoutStatus.PAID.value,
            payout_idempotency_key=payload.payout_idempotency_key,
            payout_tx_ref=payload.payout_tx_ref.strip(),
            paid_at=now,
        )
    )
    if res.rowcount == 0:
        raise ConflictError(
            message="Sổ đối soát chưa APPROVED hoặc đã chi trả trước đó (chống trả trùng)",
            code="DOUBLE_PAYOUT_BLOCKED",
        )

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="VENDOR_SETTLEMENT_PAID",
        target_table="vendor_settlements",
        target_id=settlement_id,
        payload_json={
            "payout_tx_ref": payload.payout_tx_ref.strip(),
            "net_payable_amount": existing.net_payable_amount,
        },
    )
    await db.commit()
    await db.refresh(existing)
    return VendorSettlementOut.model_validate(existing)
