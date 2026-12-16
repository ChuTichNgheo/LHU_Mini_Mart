"""Background Scheduler: Tự nhả suất giữ chỗ VietQR quá 10 phút & Cảnh báo quán trễ SLA 5 phút."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.database import db_manager
from app.core.events import OPS_LIVE_CHANNEL, event_bus, payment_order_channel
from app.core.telegram import send_telegram_alert
from app.modules.catalog.models import Product, ProductSourceType
from app.modules.inventory.models import InventoryItem, SlotItemCap
from app.modules.orders.models import (
    Order,
    OrderItem,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
    VendorOrder,
    VendorPrepStatus,
)
from app.modules.payments.models import Payment

logger = logging.getLogger("lhu_mini_mart.scheduler")


@dataclass(frozen=True, slots=True)
class ExpiredReleaseSummary:
    released_order_count: int
    released_order_ids: list[str]


async def release_expired_vietqr_orders(
    db: AsyncSession, *, now: datetime | None = None
) -> ExpiredReleaseSummary:
    """Tìm đơn VietQR quá hạn thanh toán (10p), trả lại tồn kho/suất giữ chỗ và hủy đơn an toàn."""
    current = now or datetime.now(UTC)
    expired_orders = (
        (
            await db.execute(
                select(Order).where(
                    Order.payment_method == PaymentMethod.VIETQR_SEPAY.value,
                    Order.payment_status == PaymentStatus.PENDING.value,
                    Order.order_status == OrderStatus.PENDING_PAYMENT.value,
                    Order.payment_expires_at.is_not(None),
                    Order.payment_expires_at < current,
                )
            )
        )
        .scalars()
        .all()
    )

    released_ids: list[str] = []
    for order in expired_orders:
        v_orders = (
            (await db.execute(select(VendorOrder).where(VendorOrder.order_id == order.id)))
            .scalars()
            .all()
        )
        vo_ids = [vo.id for vo in v_orders]
        if vo_ids:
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
                        )
                        .values(held_qty=InventoryItem.held_qty - item.qty)
                    )
                elif product.source_type == ProductSourceType.STUDENT_SHOP.value:
                    if product.stock_qty_simple is not None:
                        await db.execute(
                            update(Product)
                            .where(Product.id == product.id)
                            .values(stock_qty_simple=Product.stock_qty_simple + item.qty)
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
                        .values(held_portions=SlotItemCap.held_portions - item.qty)
                    )
            for vo in v_orders:
                vo.prep_status = VendorPrepStatus.CANCELLED.value

        order.payment_status = PaymentStatus.EXPIRED.value
        order.order_status = OrderStatus.CANCELLED.value

        await db.execute(
            update(Payment)
            .where(Payment.order_id == order.id, Payment.status == PaymentStatus.PENDING.value)
            .values(status=PaymentStatus.EXPIRED.value)
        )

        await record_audit_log(
            db,
            actor_id=None,
            actor_role="SYSTEM_SCHEDULER",
            action="VIETQR_ORDER_EXPIRED_RELEASED",
            target_table="orders",
            target_id=order.id,
            payload_json={"short_code": order.short_code},
        )
        released_ids.append(str(order.id))

    if released_ids:
        await db.commit()
        for oid in released_ids:
            await event_bus.publish(
                payment_order_channel(oid),
                "PAYMENT_EXPIRED",
                {"order_id": oid, "payment_status": PaymentStatus.EXPIRED.value},
            )
            await event_bus.publish(
                OPS_LIVE_CHANNEL,
                "ORDER_EXPIRED",
                {"order_id": oid},
            )

    return ExpiredReleaseSummary(
        released_order_count=len(released_ids),
        released_order_ids=released_ids,
    )


async def check_overdue_vendor_orders(
    db: AsyncSession, *, threshold_minutes: int = 5, now: datetime | None = None
) -> int:
    """Phát hiện quán đối tác quá 5 phút chưa xác nhận đơn để bắn cảnh báo SLA."""
    current = now or datetime.now(UTC)
    cutoff = current - timedelta(minutes=threshold_minutes)
    overdue = (
        (
            await db.execute(
                select(VendorOrder)
                .join(Order, Order.id == VendorOrder.order_id)
                .where(
                    VendorOrder.prep_status == VendorPrepStatus.PENDING.value,
                    Order.order_status.in_(
                        [OrderStatus.CONFIRMED.value, OrderStatus.PREPARING.value]
                    ),
                    VendorOrder.created_at < cutoff,
                )
            )
        )
        .scalars()
        .all()
    )

    if overdue:
        await event_bus.publish(
            OPS_LIVE_CHANNEL,
            "SLA_WARNING",
            {
                "overdue_count": len(overdue),
                "vendor_order_ids": [str(vo.id) for vo in overdue],
                "vendor_ids": list({str(vo.vendor_id) for vo in overdue}),
            },
        )
        await send_telegram_alert(
            "Cảnh báo Quán trễ SLA (>5 phút)",
            f"Có <b>{len(overdue)}</b> đơn quán chưa bấm NHẬN ĐƠN quá {threshold_minutes} phút. "
            "Mở Admin Command Center để gọi Hybrid ngay.",
            severity="WARNING",
        )
    return len(overdue)


class BackgroundOpsScheduler:
    """Vòng lặp định kỳ gọn nhẹ chạy trong FastAPI lifespan (không cần Celery phức tạp)."""

    def __init__(self, interval_seconds: float = 45.0) -> None:
        self._interval = interval_seconds
        self._task: asyncio.Task[None] | None = None
        self._running = False

    @property
    def is_running(self) -> bool:
        return self._running and self._task is not None and not self._task.done()

    def start(self) -> None:
        if self.is_running:
            return
        self._running = True
        self._task = asyncio.create_task(self._loop(), name="lhu-ops-scheduler")

    async def stop(self) -> None:
        self._running = False
        if self._task is not None:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
            self._task = None

    async def _loop(self) -> None:
        while self._running:
            try:
                await asyncio.sleep(self._interval)
                if db_manager.session_factory is None:
                    continue
                async with db_manager.session_factory() as db:
                    await release_expired_vietqr_orders(db)
                    await check_overdue_vendor_orders(db)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.exception("Background scheduler iteration failed: %s", exc)


ops_scheduler = BackgroundOpsScheduler()
