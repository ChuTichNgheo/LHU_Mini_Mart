"""Nghiệp vụ Allocation: trạm nhận hàng, đợt giao, Shipper (Campus-First), Snapshot & Map Config."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import ConflictError, NotFoundError
from app.core.geo import MapPinUpdate
from app.core.rbac import CurrentUser, UserRole
from app.modules.allocation.models import (
    AllocationSnapshot,
    DeliverySlot,
    PickupStation,
    Shipper,
    ShipperCampus,
)
from app.modules.allocation.schemas import (
    AllocationSnapshotOut,
    CampusPreset,
    CampusPresetsUpdate,
    DeliveryFeeRules,
    DeliverySlotCreate,
    DeliverySlotOut,
    LockSnapshotRequest,
    MapBoundsConfig,
    PickupStationCreate,
    PickupStationOut,
    ShipperCampusesUpdate,
    ShipperCreate,
    ShipperOut,
)
from app.modules.auth.models import User
from app.modules.campuses.models import Campus
from app.modules.ops.models import SiteSetting
from app.modules.vendors.service import validate_campus_ids

MAP_BOUNDS_SETTING_KEY = "map_bounds"
CAMPUS_PRESETS_SETTING_KEY = "campus_presets"


async def _hydrate_shippers_out(db: AsyncSession, shippers: list[Shipper]) -> list[ShipperOut]:
    if not shippers:
        return []
    shipper_ids = [s.id for s in shippers]
    rows = (
        await db.execute(
            select(ShipperCampus.shipper_id, ShipperCampus.campus_id).where(
                ShipperCampus.shipper_id.in_(shipper_ids)
            )
        )
    ).all()
    by_shipper: dict[uuid.UUID, list[uuid.UUID]] = defaultdict(list)
    for sid, cid in rows:
        by_shipper[sid].append(cid)

    result: list[ShipperOut] = []
    for sh in shippers:
        dto = ShipperOut.model_validate(sh)
        dto.campus_ids = by_shipper.get(sh.id, [])
        result.append(dto)
    return result


async def _hydrate_shipper_out(db: AsyncSession, shipper: Shipper) -> ShipperOut:
    return (await _hydrate_shippers_out(db, [shipper]))[0]


async def list_stations(
    db: AsyncSession,
    *,
    campus_id: uuid.UUID | None = None,
    is_pinned: bool | None = None,
) -> list[PickupStationOut]:
    stmt = select(PickupStation).order_by(PickupStation.name)
    if campus_id is not None:
        stmt = stmt.where(PickupStation.campus_id == campus_id)
    if is_pinned is not None:
        stmt = stmt.where(PickupStation.is_pinned.is_(is_pinned))
    rows = (await db.execute(stmt)).scalars().all()
    return [PickupStationOut.model_validate(r) for r in rows]


async def create_station(
    db: AsyncSession, payload: PickupStationCreate, admin: CurrentUser
) -> PickupStationOut:
    if await db.get(Campus, payload.campus_id) is None:
        raise NotFoundError(message="Không tìm thấy cơ sở", code="CAMPUS_NOT_FOUND")

    station = PickupStation(
        campus_id=payload.campus_id,
        name=payload.name.strip(),
        compartments=list(dict.fromkeys(payload.compartments)),
        status=payload.status.value,
        map_x=payload.map_x,
        map_y=payload.map_y,
        is_pinned=payload.is_pinned,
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
        payload_json={
            "campus_id": str(station.campus_id),
            "name": station.name,
            "compartments": station.compartments,
            "is_pinned": station.is_pinned,
        },
    )
    await db.commit()
    await db.refresh(station)
    return PickupStationOut.model_validate(station)


async def update_station_pin(
    db: AsyncSession,
    station_id: uuid.UUID,
    payload: MapPinUpdate,
    admin: CurrentUser,
) -> PickupStationOut:
    """Admin gắn hoặc gỡ ghim tọa độ WGS84 cho Trạm nhận hàng trên bản đồ."""
    station = await db.get(PickupStation, station_id)
    if station is None:
        raise NotFoundError(message="Không tìm thấy trạm nhận hàng", code="STATION_NOT_FOUND")

    station.map_x = payload.map_x
    station.map_y = payload.map_y
    station.is_pinned = payload.is_pinned

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="PICKUP_STATION_PIN_UPDATED",
        target_table="pickup_stations",
        target_id=station.id,
        payload_json={
            "name": station.name,
            "map_x": station.map_x,
            "map_y": station.map_y,
            "is_pinned": station.is_pinned,
        },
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


async def list_shippers(
    db: AsyncSession, *, campus_id: uuid.UUID | None = None
) -> list[ShipperOut]:
    stmt = select(Shipper)
    if campus_id is not None:
        stmt = stmt.where(
            Shipper.id.in_(
                select(ShipperCampus.shipper_id).where(ShipperCampus.campus_id == campus_id)
            )
        )
    rows = list((await db.execute(stmt)).scalars().all())
    return await _hydrate_shippers_out(db, rows)


async def create_shipper(
    db: AsyncSession, payload: ShipperCreate, admin: CurrentUser
) -> ShipperOut:
    user = await db.get(User, payload.user_id)
    if user is None:
        raise NotFoundError(message="Không tìm thấy tài khoản Shipper", code="USER_NOT_FOUND")

    valid_campus_ids = await validate_campus_ids(db, payload.campus_ids)

    existing = (
        await db.execute(select(Shipper).where(Shipper.user_id == payload.user_id))
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(message="Người dùng này đã là Shipper", code="SHIPPER_EXISTS")

    shipper = Shipper(
        user_id=payload.user_id,
        basket_capacity_units=payload.basket_capacity_units,
        status=payload.status.value,
    )
    db.add(shipper)
    if user.role == UserRole.CUSTOMER.value:
        user.role = UserRole.SHIPPER.value

    await db.flush()
    for cid in valid_campus_ids:
        db.add(ShipperCampus(shipper_id=shipper.id, campus_id=cid))

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="SHIPPER_CREATED",
        target_table="shippers",
        target_id=shipper.id,
        payload_json={
            "campus_ids": [str(c) for c in valid_campus_ids],
            "basket_capacity_units": payload.basket_capacity_units,
        },
    )
    await db.commit()
    await db.refresh(shipper)
    return await _hydrate_shipper_out(db, shipper)


async def update_shipper_campuses(
    db: AsyncSession,
    shipper_id: uuid.UUID,
    payload: ShipperCampusesUpdate,
    admin: CurrentUser,
) -> ShipperOut:
    """Admin gán nhanh 1 Shipper phụ trách nhiều cơ sở LHU."""
    shipper = await db.get(Shipper, shipper_id)
    if shipper is None:
        raise NotFoundError(message="Không tìm thấy Shipper", code="SHIPPER_NOT_FOUND")

    valid_ids = await validate_campus_ids(db, payload.campus_ids)
    await db.execute(delete(ShipperCampus).where(ShipperCampus.shipper_id == shipper.id))
    for cid in valid_ids:
        db.add(ShipperCampus(shipper_id=shipper.id, campus_id=cid))

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="SHIPPER_CAMPUSES_UPDATED",
        target_table="shipper_campuses",
        target_id=shipper.id,
        payload_json={"campus_ids": [str(c) for c in valid_ids]},
    )
    await db.commit()
    await db.refresh(shipper)
    return await _hydrate_shipper_out(db, shipper)


async def lock_allocation_snapshot(
    db: AsyncSession, payload: LockSnapshotRequest, admin: CurrentUser
) -> AllocationSnapshotOut:
    """Đóng băng cấu hình Shipper ↔ Cơ sở ↔ Trạm & biểu phí cho đợt giao (chống sửa hồi tố)."""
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

    campuses = (await db.execute(select(Campus).order_by(Campus.short_code))).scalars().all()
    stations = (await db.execute(select(PickupStation))).scalars().all()
    shippers = list((await db.execute(select(Shipper))).scalars().all())
    shipper_campus_rows = (
        await db.execute(select(ShipperCampus.shipper_id, ShipperCampus.campus_id))
    ).all()

    campuses_by_shipper: dict[uuid.UUID, list[str]] = defaultdict(list)
    shippers_by_campus: dict[uuid.UUID, list[str]] = defaultdict(list)
    for sid, cid in shipper_campus_rows:
        campuses_by_shipper[sid].append(str(cid))
        shippers_by_campus[cid].append(str(sid))

    stations_by_campus: dict[uuid.UUID, list[str]] = defaultdict(list)
    for st in stations:
        stations_by_campus[st.campus_id].append(str(st.id))

    campus_routes_json = {
        str(c.id): {
            "campus_id": str(c.id),
            "short_code": c.short_code,
            "name": c.name,
            "status": c.status,
            "map_x": c.map_x,
            "map_y": c.map_y,
            "is_pinned": c.is_pinned,
            "station_ids": stations_by_campus.get(c.id, []),
            "shipper_ids": shippers_by_campus.get(c.id, []),
        }
        for c in campuses
    }

    snapshot = AllocationSnapshot(
        slot_id=payload.slot_id,
        service_date=payload.service_date,
        campus_routes_json=campus_routes_json,
        station_config_json={
            str(s.id): {
                "name": s.name,
                "campus_id": str(s.campus_id),
                "compartments": s.compartments,
                "status": s.status,
                "map_x": s.map_x,
                "map_y": s.map_y,
                "is_pinned": s.is_pinned,
            }
            for s in stations
        },
        shipper_assignment_json={
            str(sh.id): {
                "user_id": str(sh.user_id),
                "campus_ids": campuses_by_shipper.get(sh.id, []),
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


async def get_map_bounds(db: AsyncSession) -> MapBoundsConfig:
    """Đọc cấu hình khung/đa giác bản đồ LHU từ site_settings['map_bounds']."""
    row = await db.get(SiteSetting, MAP_BOUNDS_SETTING_KEY)
    if row is None or not isinstance(row.value_json, dict):
        return MapBoundsConfig()
    return MapBoundsConfig.model_validate(row.value_json)


async def update_map_bounds(
    db: AsyncSession, payload: MapBoundsConfig, admin: CurrentUser
) -> MapBoundsConfig:
    """Lưu cấu hình tâm, zoom & đa giác khoanh vùng LHU vào site_settings['map_bounds']."""
    serialized = payload.model_dump(mode="json")
    row = await db.get(SiteSetting, MAP_BOUNDS_SETTING_KEY)
    if row is None:
        row = SiteSetting(
            key=MAP_BOUNDS_SETTING_KEY,
            value_json=serialized,
            category="MAP",
            description="Cấu hình tâm, zoom và khung/đa giác bản đồ LHU",
            is_public=True,
            updated_by=admin.id,
        )
        db.add(row)
    else:
        row.value_json = serialized
        row.category = "MAP"
        row.is_public = True
        row.updated_by = admin.id

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="MAP_BOUNDS_UPDATED",
        target_table="site_settings",
        target_id=MAP_BOUNDS_SETTING_KEY,
        payload_json={
            "center_lng": payload.center_lng,
            "center_lat": payload.center_lat,
            "zoom": payload.zoom,
            "polygon_points": len(payload.polygon),
        },
    )
    await db.commit()
    return payload


async def list_campus_presets(db: AsyncSession) -> list[CampusPreset]:
    """Đọc các nhóm cơ sở lưu nhanh (VD: 'Cụm chính', 'Tối KTX') từ site_settings."""
    row = await db.get(SiteSetting, CAMPUS_PRESETS_SETTING_KEY)
    if row is None or not isinstance(row.value_json, list):
        return []
    return [CampusPreset.model_validate(item) for item in row.value_json]


async def update_campus_presets(
    db: AsyncSession, payload: CampusPresetsUpdate, admin: CurrentUser
) -> list[CampusPreset]:
    """Lưu danh sách nhóm cơ sở nhanh do Admin tự đặt tên vào site_settings['campus_presets']."""
    seen_ids: set[str] = set()
    all_campus_ids: list[uuid.UUID] = []
    cleaned: list[CampusPreset] = []

    for preset in payload.presets:
        pid = preset.id.strip()
        if pid in seen_ids:
            raise ConflictError(
                message=f"Mã preset '{pid}' bị trùng lặp", code="DUPLICATE_PRESET_ID"
            )
        seen_ids.add(pid)
        deduped_campuses = list(dict.fromkeys(preset.campus_ids))
        all_campus_ids.extend(deduped_campuses)
        cleaned.append(
            CampusPreset(
                id=pid,
                name=preset.name.strip(),
                campus_ids=deduped_campuses,
                description=preset.description.strip() if preset.description else None,
            )
        )

    if all_campus_ids:
        await validate_campus_ids(db, all_campus_ids)

    serialized = [p.model_dump(mode="json") for p in cleaned]
    row = await db.get(SiteSetting, CAMPUS_PRESETS_SETTING_KEY)
    if row is None:
        row = SiteSetting(
            key=CAMPUS_PRESETS_SETTING_KEY,
            value_json=serialized,
            category="DISPATCH",
            description="Nhóm cơ sở lưu nhanh phục vụ điều phối (VD: Cụm chính, Tối KTX)",
            is_public=False,
            updated_by=admin.id,
        )
        db.add(row)
    else:
        row.value_json = serialized
        row.category = "DISPATCH"
        row.updated_by = admin.id

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="CAMPUS_PRESETS_UPDATED",
        target_table="site_settings",
        target_id=CAMPUS_PRESETS_SETTING_KEY,
        payload_json={"preset_count": len(cleaned), "preset_names": [p.name for p in cleaned]},
    )
    await db.commit()
    return cleaned
