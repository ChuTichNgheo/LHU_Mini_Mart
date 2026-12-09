"""Nghiệp vụ Allocation: quản lý trạm, khung giờ, Shipper & khóa Snapshot theo đợt."""

from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import ConflictError, NotFoundError
from app.core.rbac import CurrentUser, UserRole
from app.modules.allocation.models import (
    AllocationSnapshot,
    DeliverySlot,
    PickupStation,
    Shipper,
)
from app.modules.allocation.schemas import (
    AllocationSnapshotOut,
    DeliveryFeeRules,
    DeliverySlotCreate,
    DeliverySlotOut,
    LockSnapshotRequest,
    PickupStationCreate,
    PickupStationOut,
    ShipperCreate,
    ShipperOut,
)
from app.modules.auth.models import User
from app.modules.campuses.models import Campus, DeliveryZone


async def list_stations(db: AsyncSession) -> list[PickupStationOut]:
    rows = (await db.execute(select(PickupStation).order_by(PickupStation.name))).scalars().all()
    return [PickupStationOut.model_validate(r) for r in rows]


async def create_station(
    db: AsyncSession, payload: PickupStationCreate, admin: CurrentUser
) -> PickupStationOut:
    if await db.get(DeliveryZone, payload.zone_id) is None:
        raise NotFoundError(message="Không tìm thấy vùng giao hàng", code="ZONE_NOT_FOUND")
    if await db.get(Campus, payload.campus_id) is None:
        raise NotFoundError(message="Không tìm thấy cơ sở", code="CAMPUS_NOT_FOUND")

    station = PickupStation(
        zone_id=payload.zone_id,
        campus_id=payload.campus_id,
        name=payload.name.strip(),
        compartments=list(dict.fromkeys(payload.compartments)),
        status=payload.status.value,
        map_x=payload.map_x,
        map_y=payload.map_y,
    )
    db.add(station)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="PICKUP_STATION_CREATED",
        target_table="pickup_stations",
        target_id=station.id,
        payload_json={"name": station.name, "compartments": station.compartments},
    )
    await db.commit()
    await db.refresh(station)
    return PickupStationOut.model_validate(station)


async def list_slots(db: AsyncSession) -> list[DeliverySlotOut]:
    rows = (
        (await db.execute(select(DeliverySlot).order_by(DeliverySlot.order_cutoff_at)))
        .scalars()
        .all()
    )
    return [DeliverySlotOut.model_validate(r) for r in rows]


async def create_slot(
    db: AsyncSession, payload: DeliverySlotCreate, admin: CurrentUser
) -> DeliverySlotOut:
    code = payload.code.strip().upper()
    dup = (
        await db.execute(select(DeliverySlot).where(DeliverySlot.code == code))
    ).scalar_one_or_none()
    if dup is not None:
        raise ConflictError(message=f"Mã đợt '{code}' đã tồn tại", code="SLOT_EXISTS")

    slot = DeliverySlot(
        code=code,
        label=payload.label.strip(),
        order_cutoff_at=payload.order_cutoff_at,
        collect_start_at=payload.collect_start_at,
        pickup_start_at=payload.pickup_start_at,
        pickup_end_at=payload.pickup_end_at,
        reminder_at=payload.reminder_at,
        is_active=payload.is_active,
    )
    db.add(slot)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="DELIVERY_SLOT_CREATED",
        target_table="delivery_slots",
        target_id=slot.id,
        payload_json={"code": slot.code, "label": slot.label},
    )
    await db.commit()
    await db.refresh(slot)
    return DeliverySlotOut.model_validate(slot)


async def list_shippers(db: AsyncSession) -> list[ShipperOut]:
    rows = (await db.execute(select(Shipper))).scalars().all()
    return [ShipperOut.model_validate(r) for r in rows]


async def create_shipper(
    db: AsyncSession, payload: ShipperCreate, admin: CurrentUser
) -> ShipperOut:
    user = await db.get(User, payload.user_id)
    if user is None:
        raise NotFoundError(message="Không tìm thấy tài khoản Shipper", code="USER_NOT_FOUND")
    if await db.get(DeliveryZone, payload.zone_id) is None:
        raise NotFoundError(message="Không tìm thấy vùng giao hàng", code="ZONE_NOT_FOUND")

    existing = (
        await db.execute(select(Shipper).where(Shipper.user_id == payload.user_id))
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(message="Người dùng này đã là Shipper", code="SHIPPER_EXISTS")

    shipper = Shipper(
        user_id=payload.user_id,
        zone_id=payload.zone_id,
        basket_capacity_units=payload.basket_capacity_units,
        status=payload.status.value,
    )
    db.add(shipper)
    if user.role == UserRole.CUSTOMER.value:
        user.role = UserRole.SHIPPER.value

    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="SHIPPER_CREATED",
        target_table="shippers",
        target_id=shipper.id,
        payload_json={
            "zone_id": str(payload.zone_id),
            "basket_capacity_units": payload.basket_capacity_units,
        },
    )
    await db.commit()
    await db.refresh(shipper)
    return ShipperOut.model_validate(shipper)


async def lock_allocation_snapshot(
    db: AsyncSession, payload: LockSnapshotRequest, admin: CurrentUser
) -> AllocationSnapshotOut:
    """Chụp và khóa cứng cấu hình vùng/trạm/shipper/biểu phí cho đợt giao (chống sửa hồi tố)."""
    slot = await db.get(DeliverySlot, payload.slot_id)
    if slot is None:
        raise NotFoundError(message="Không tìm thấy đợt giao", code="SLOT_NOT_FOUND")

    existing = (
        await db.execute(
            select(AllocationSnapshot).where(
                AllocationSnapshot.slot_id == payload.slot_id,
                AllocationSnapshot.service_date == payload.service_date,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(
            message="Cấu hình của đợt giao này đã được khóa snapshot, không thể ghi đè hồi tố",
            code="SNAPSHOT_ALREADY_LOCKED",
        )

    zones = (await db.execute(select(DeliveryZone))).scalars().all()
    stations = (await db.execute(select(PickupStation))).scalars().all()
    shippers = (await db.execute(select(Shipper))).scalars().all()

    snapshot = AllocationSnapshot(
        slot_id=payload.slot_id,
        service_date=payload.service_date,
        zone_config_json={
            z.code: {"id": str(z.id), "name": z.name, "is_active": z.is_active} for z in zones
        },
        station_config_json={
            str(s.id): {
                "name": s.name,
                "campus_id": str(s.campus_id),
                "compartments": s.compartments,
                "status": s.status,
            }
            for s in stations
        },
        shipper_assignment_json={
            str(sh.id): {
                "user_id": str(sh.user_id),
                "zone_id": str(sh.zone_id),
                "basket_capacity_units": sh.basket_capacity_units,
                "status": sh.status,
            }
            for sh in shippers
        },
        fee_rules_json=payload.fee_rules.model_dump(),
    )
    db.add(snapshot)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="ALLOCATION_SNAPSHOT_LOCKED",
        target_table="allocation_snapshots",
        target_id=snapshot.id,
        payload_json={"slot_id": str(payload.slot_id), "service_date": str(payload.service_date)},
    )
    await db.commit()
    await db.refresh(snapshot)
    return AllocationSnapshotOut.model_validate(snapshot)


async def get_fee_rules_for_slot(
    db: AsyncSession, slot_id: uuid.UUID, service_date: date
) -> DeliveryFeeRules:
    snap = (
        await db.execute(
            select(AllocationSnapshot).where(
                AllocationSnapshot.slot_id == slot_id,
                AllocationSnapshot.service_date == service_date,
            )
        )
    ).scalar_one_or_none()
    if snap is not None and snap.fee_rules_json:
        return DeliveryFeeRules.model_validate(snap.fee_rules_json)
    return DeliveryFeeRules()


async def list_snapshots(
    db: AsyncSession, service_date: date | None = None
) -> list[AllocationSnapshotOut]:
    stmt = select(AllocationSnapshot).order_by(AllocationSnapshot.locked_at.desc())
    if service_date is not None:
        stmt = stmt.where(AllocationSnapshot.service_date == service_date)
    rows = (await db.execute(stmt)).scalars().all()
    return [AllocationSnapshotOut.model_validate(r) for r in rows]
