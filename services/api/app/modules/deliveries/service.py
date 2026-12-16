"""Nghiệp vụ Deliveries: sinh mã B482 CSPRNG chống trùng, bàn giao trạm & giỏ xe Shipper."""

from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.core.rbac import CurrentUser, UserRole
from app.modules.allocation.models import PickupStation, Shipper
from app.modules.deliveries.models import (
    DeliveryTask,
    PickupTicket,
    PickupTicketStatus,
)
from app.modules.deliveries.schemas import (
    CompleteDeliveryTaskRequest,
    CreateDeliveryTaskRequest,
    DeliveryTaskOut,
    FallbackDropRequest,
    HandoverTicketRequest,
    IssuePickupTicketRequest,
    PickupTicketOut,
    ShipperBasketStatusOut,
)
from app.modules.orders.models import (
    DeliveryMode,
    Order,
    OrderItem,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
    VendorOrder,
)


async def issue_pickup_ticket(
    db: AsyncSession, payload: IssuePickupTicketRequest, actor: CurrentUser
) -> PickupTicketOut:
    """Sinh mã nhận hàng 4 ký tự <Ngăn A-F><3 chữ số> (VD: B482) bằng CSPRNG không trùng."""
    order = await db.get(Order, payload.order_id)
    if order is None:
        raise NotFoundError(message="Không tìm thấy đơn hàng", code="ORDER_NOT_FOUND")

    existing = (
        await db.execute(select(PickupTicket).where(PickupTicket.order_id == order.id))
    ).scalar_one_or_none()
    if existing is not None:
        return PickupTicketOut.model_validate(existing)

    station = await db.get(PickupStation, payload.station_id)
    if station is None:
        raise NotFoundError(message="Không tìm thấy trạm nhận hàng", code="STATION_NOT_FOUND")

    available_compartments = station.compartments or ["A", "B", "C", "D", "E", "F"]
    if payload.preferred_compartment and payload.preferred_compartment in available_compartments:
        compartment = payload.preferred_compartment
    else:
        compartment = secrets.choice(available_compartments)

    existing_codes = set(
        (
            await db.execute(
                select(PickupTicket.pickup_code).where(
                    PickupTicket.station_id == station.id,
                    PickupTicket.slot_id == order.slot_id,
                )
            )
        )
        .scalars()
        .all()
    )

    pickup_code: str | None = None
    for _ in range(50):
        candidate = f"{compartment}{secrets.randbelow(1000):03d}"
        if candidate not in existing_codes:
            pickup_code = candidate
            break

    if pickup_code is None:
        raise ConflictError(
            message="Không thể sinh mã nhận hàng mới cho ngăn này trong đợt hiện tại",
            code="PICKUP_CODE_EXHAUSTED",
        )

    verify_pin = f"{secrets.randbelow(10000):04d}"
    ticket = PickupTicket(
        order_id=order.id,
        station_id=station.id,
        slot_id=order.slot_id,
        compartment=compartment,
        pickup_code=pickup_code,
        verify_pin=verify_pin,
        status=PickupTicketStatus.WAITING_AT_STATION.value,
    )
    db.add(ticket)
    order.station_id = station.id
    order.order_status = OrderStatus.AT_STATION.value

    await db.flush()
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PICKUP_TICKET_ISSUED",
        target_table="pickup_tickets",
        target_id=ticket.id,
        payload_json={"order_id": str(order.id), "pickup_code": pickup_code},
    )
    await db.commit()
    await db.refresh(ticket)
    return PickupTicketOut.model_validate(ticket)


async def get_or_issue_customer_ticket(
    db: AsyncSession, order_id: uuid.UUID, actor: CurrentUser
) -> PickupTicketOut:
    """Cho phép khách hàng (hoặc Admin) lấy Boarding Pass B482 khi đơn đã thanh toán/COD.

    Không tự đổi order_status sang AT_STATION để giữ độ chính xác của Live Order Tracker.
    """
    order = await db.get(Order, order_id)
    if order is None:
        raise NotFoundError(message="Không tìm thấy đơn hàng", code="ORDER_NOT_FOUND")
    if actor.role != UserRole.ADMIN and order.customer_id != actor.id:
        raise ForbiddenError(
            message="Bạn không có quyền xem thẻ nhận hàng này",
            code="ORDER_FORBIDDEN",
        )

    existing = (
        await db.execute(select(PickupTicket).where(PickupTicket.order_id == order.id))
    ).scalar_one_or_none()
    if existing is not None:
        return PickupTicketOut.model_validate(existing)

    if order.delivery_mode == DeliveryMode.CAMPUS_MEETUP.value or order.station_id is None:
        raise NotFoundError(
            message="Đơn tự giao trong sân trường không dùng thẻ trạm ngăn A–F",
            code="TICKET_NOT_APPLICABLE",
        )
    if (
        order.payment_method == PaymentMethod.VIETQR_SEPAY.value
        and order.payment_status != PaymentStatus.PAID.value
    ):
        raise NotFoundError(
            message="Thẻ nhận hàng sẽ tự động mở sau khi xác nhận thanh toán VietQR",
            code="TICKET_NOT_READY",
        )

    station = await db.get(PickupStation, order.station_id)
    if station is None:
        raise NotFoundError(message="Không tìm thấy trạm nhận hàng", code="STATION_NOT_FOUND")

    available_compartments = station.compartments or ["A", "B", "C", "D", "E", "F"]
    compartment = secrets.choice(available_compartments)
    existing_codes = set(
        (
            await db.execute(
                select(PickupTicket.pickup_code).where(
                    PickupTicket.station_id == station.id,
                    PickupTicket.slot_id == order.slot_id,
                )
            )
        )
        .scalars()
        .all()
    )

    pickup_code: str | None = None
    for _ in range(50):
        candidate = f"{compartment}{secrets.randbelow(1000):03d}"
        if candidate not in existing_codes:
            pickup_code = candidate
            break
    if pickup_code is None:
        raise ConflictError(
            message="Không thể sinh mã nhận hàng mới cho ngăn này trong đợt hiện tại",
            code="PICKUP_CODE_EXHAUSTED",
        )

    ticket = PickupTicket(
        order_id=order.id,
        station_id=station.id,
        slot_id=order.slot_id,
        compartment=compartment,
        pickup_code=pickup_code,
        verify_pin=f"{secrets.randbelow(10000):04d}",
        status=PickupTicketStatus.WAITING_AT_STATION.value,
    )
    db.add(ticket)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PICKUP_TICKET_PROVISIONED",
        target_table="pickup_tickets",
        target_id=ticket.id,
        payload_json={"order_id": str(order.id), "pickup_code": pickup_code},
    )
    await db.commit()
    await db.refresh(ticket)
    return PickupTicketOut.model_validate(ticket)


async def handover_pickup_ticket(
    db: AsyncSession,
    ticket_id: uuid.UUID,
    payload: HandoverTicketRequest,
    actor: CurrentUser,
) -> PickupTicketOut:
    """Bàn giao hàng tại trạm sau khi đối chiếu mã xác minh phụ 4 số."""
    ticket = await db.get(PickupTicket, ticket_id)
    if ticket is None:
        raise NotFoundError(message="Không tìm thấy thẻ nhận hàng", code="TICKET_NOT_FOUND")
    if ticket.status not in (
        PickupTicketStatus.WAITING_AT_STATION.value,
        PickupTicketStatus.REMINDED.value,
    ):
        raise ConflictError(
            message=f"Thẻ nhận hàng đang ở trạng thái {ticket.status}, không thể bàn giao",
            code="INVALID_TICKET_STATE",
        )
    if not secrets.compare_digest(ticket.verify_pin, payload.verify_pin):
        raise BadRequestError(
            message="Mã PIN xác minh 4 số không khớp",
            code="INVALID_VERIFY_PIN",
        )

    now = datetime.now(UTC)
    ticket.status = PickupTicketStatus.RECEIVED.value
    ticket.handed_over_at = now

    order = await db.get(Order, ticket.order_id)
    if order is not None:
        order.order_status = OrderStatus.COMPLETED.value

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PICKUP_TICKET_HANDED_OVER",
        target_table="pickup_tickets",
        target_id=ticket.id,
        payload_json={"pickup_code": ticket.pickup_code},
    )
    await db.commit()
    await db.refresh(ticket)
    return PickupTicketOut.model_validate(ticket)


async def fallback_drop_ticket(
    db: AsyncSession,
    ticket_id: uuid.UUID,
    payload: FallbackDropRequest,
    actor: CurrentUser,
) -> PickupTicketOut:
    """Chuyển giao phòng dự phòng khi quá giờ nhận (chỉ khi khách đã đồng ý allow_fallback_drop)."""
    ticket = await db.get(PickupTicket, ticket_id)
    if ticket is None:
        raise NotFoundError(message="Không tìm thấy thẻ nhận hàng", code="TICKET_NOT_FOUND")

    order = await db.get(Order, ticket.order_id)
    if order is None or not order.allow_fallback_drop or order.fallback_location_id is None:
        raise BadRequestError(
            message="Đơn hàng này không cho phép giao phòng dự phòng",
            code="FALLBACK_NOT_ALLOWED",
        )

    ticket.status = PickupTicketStatus.DROPPED_OFF_FALLBACK.value
    ticket.fallback_photo_url = payload.fallback_photo_url
    ticket.handed_over_at = datetime.now(UTC)
    order.order_status = OrderStatus.FALLBACK_DROPPED.value

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PICKUP_TICKET_FALLBACK_DROPPED",
        target_table="pickup_tickets",
        target_id=ticket.id,
        payload_json={"fallback_location_id": str(order.fallback_location_id)},
    )
    await db.commit()
    await db.refresh(ticket)
    return PickupTicketOut.model_validate(ticket)


async def create_delivery_task(
    db: AsyncSession, payload: CreateDeliveryTaskRequest, actor: CurrentUser
) -> DeliveryTaskOut:
    if await db.get(Shipper, payload.shipper_id) is None:
        raise NotFoundError(message="Không tìm thấy Shipper", code="SHIPPER_NOT_FOUND")
    if await db.get(VendorOrder, payload.vendor_order_id) is None:
        raise NotFoundError(message="Không tìm thấy đơn quán", code="VENDOR_ORDER_NOT_FOUND")

    task = DeliveryTask(
        slot_id=payload.slot_id,
        shipper_id=payload.shipper_id,
        task_type=payload.task_type.value,
        vendor_order_id=payload.vendor_order_id,
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)
    return DeliveryTaskOut.model_validate(task)


async def complete_delivery_task(
    db: AsyncSession,
    task_id: uuid.UUID,
    payload: CompleteDeliveryTaskRequest,
    actor: CurrentUser,
) -> DeliveryTaskOut:
    task = await db.get(DeliveryTask, task_id)
    if task is None:
        raise NotFoundError(message="Không tìm thấy nhiệm vụ giao nhận", code="TASK_NOT_FOUND")

    task.verified_label_ok = payload.verified_label_ok
    task.completed_at = datetime.now(UTC)
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="DELIVERY_TASK_COMPLETED",
        target_table="delivery_tasks",
        target_id=task.id,
        payload_json={"verified_label_ok": task.verified_label_ok},
    )
    await db.commit()
    await db.refresh(task)
    return DeliveryTaskOut.model_validate(task)


async def get_shipper_basket_status(
    db: AsyncSession, shipper_id: uuid.UUID, slot_id: uuid.UUID
) -> ShipperBasketStatusOut:
    """Tính sức chứa giỏ xe quy đổi của Shipper trong đợt (cảnh báo >= 85%, đầy >= 100%)."""
    shipper = await db.get(Shipper, shipper_id)
    if shipper is None:
        raise NotFoundError(message="Không tìm thấy Shipper", code="SHIPPER_NOT_FOUND")

    vo_ids = (
        (
            await db.execute(
                select(DeliveryTask.vendor_order_id)
                .where(
                    DeliveryTask.shipper_id == shipper_id,
                    DeliveryTask.slot_id == slot_id,
                )
                .distinct()
            )
        )
        .scalars()
        .all()
    )

    used_units = 0
    if vo_ids:
        total = (
            await db.execute(
                select(func.coalesce(func.sum(OrderItem.capacity_units_total), 0)).where(
                    OrderItem.vendor_order_id.in_(vo_ids)
                )
            )
        ).scalar_one()
        used_units = int(total)

    max_units = max(1, shipper.basket_capacity_units)
    utilization = round((used_units / max_units) * 100, 1)
    if used_units >= max_units:
        basket_state = "FULL"
    elif utilization >= 85.0:
        basket_state = "NEAR_FULL"
    else:
        basket_state = "OK"

    return ShipperBasketStatusOut(
        shipper_id=shipper_id,
        slot_id=slot_id,
        used_units=used_units,
        max_units=max_units,
        utilization_percent=utilization,
        status=basket_state,
    )
