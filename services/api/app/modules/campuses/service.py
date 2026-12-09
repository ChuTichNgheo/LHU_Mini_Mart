"""Nghiệp vụ quản lý 9 địa điểm LHU, phân vùng A/B & kiểm tra phòng giao dự phòng."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.rbac import CurrentUser
from app.modules.campuses.models import (
    Campus,
    CampusShortCode,
    CampusStatus,
    DeliveryZone,
    PickupLocation,
    PickupLocationType,
)
from app.modules.campuses.schemas import (
    CampusCreate,
    CampusOut,
    CampusUpdate,
    DeliveryZoneCreate,
    DeliveryZoneOut,
    LocationEligibilityOut,
    PickupLocationCreate,
    PickupLocationOut,
    PickupLocationUpdate,
    SeedCampusesResult,
)

# 9 địa điểm chuẩn hóa của Đại học Lạc Hồng (tọa độ Biên Hòa, Đồng Nai cho MapLibre GL JS)
_DEFAULT_LHU_ZONES: tuple[tuple[str, str], ...] = (
    ("ZONE_A", "Vùng A (Cơ sở 3 · Ký túc xá · Cơ sở Dược)"),
    ("ZONE_B", "Vùng B (Cơ sở 1 · Cơ sở 2)"),
)

_DEFAULT_LHU_CAMPUSES: tuple[tuple[str, str, str | None, str, float, float], ...] = (
    ("1", "Cơ sở 1 — Trụ sở chính (Huỳnh Văn Nghệ)", "ZONE_B", "ACTIVE", 106.8031, 10.9535),
    ("2", "Cơ sở 2 — Khoa Công nghệ Thông tin", "ZONE_B", "ACTIVE", 106.8042, 10.9548),
    ("3", "Cơ sở 3 — Bửu Long", "ZONE_A", "ACTIVE", 106.7988, 10.9612),
    ("4", "Cơ sở 4 — Đại học Lạc Hồng", None, "LOCKED", 106.8065, 10.9562),
    ("5", "Cơ sở 5 — Đại học Lạc Hồng", None, "LOCKED", 106.8078, 10.9574),
    ("6", "Cơ sở 6 — Đại học Lạc Hồng", None, "LOCKED", 106.8091, 10.9585),
    ("D", "Cơ sở Dược (Khoa Dược LHU)", "ZONE_A", "ACTIVE", 106.7975, 10.9624),
    ("K", "Ký túc xá Sinh viên LHU (KTX)", "ZONE_A", "ACTIVE", 106.7996, 10.9631),
    ("T", "Trung tâm Giáo dục Thể chất (GDTC)", None, "COMING_SOON", 106.8015, 10.9648),
)


async def list_zones(db: AsyncSession) -> list[DeliveryZoneOut]:
    rows = (await db.execute(select(DeliveryZone).order_by(DeliveryZone.code))).scalars().all()
    return [DeliveryZoneOut.model_validate(row) for row in rows]


async def create_zone(
    db: AsyncSession, payload: DeliveryZoneCreate, admin: CurrentUser
) -> DeliveryZoneOut:
    existing = await db.execute(select(DeliveryZone).where(DeliveryZone.code == payload.code))
    if existing.scalar_one_or_none() is not None:
        raise ConflictError(message=f"Mã vùng {payload.code} đã tồn tại", code="ZONE_EXISTS")

    zone = DeliveryZone(code=payload.code, name=payload.name, is_active=payload.is_active)
    db.add(zone)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="DELIVERY_ZONE_CREATED",
        target_table="delivery_zones",
        target_id=zone.id,
        payload_json={"code": zone.code, "name": zone.name},
    )
    await db.commit()
    await db.refresh(zone)
    return DeliveryZoneOut.model_validate(zone)


async def list_campuses(
    db: AsyncSession,
    *,
    status: CampusStatus | None = None,
    zone_id: uuid.UUID | None = None,
) -> list[CampusOut]:
    stmt = select(Campus).order_by(Campus.short_code)
    if status is not None:
        stmt = stmt.where(Campus.status == status.value)
    if zone_id is not None:
        stmt = stmt.where(Campus.zone_id == zone_id)
    rows = (await db.execute(stmt)).scalars().all()
    return [CampusOut.model_validate(row) for row in rows]


async def create_campus(db: AsyncSession, payload: CampusCreate, admin: CurrentUser) -> CampusOut:
    existing = await db.execute(select(Campus).where(Campus.short_code == payload.short_code.value))
    if existing.scalar_one_or_none() is not None:
        raise ConflictError(
            message=f"Mã cơ sở {payload.short_code.value} đã tồn tại",
            code="CAMPUS_EXISTS",
        )

    if payload.zone_id is not None and await db.get(DeliveryZone, payload.zone_id) is None:
        raise NotFoundError(message="Không tìm thấy vùng giao hàng", code="ZONE_NOT_FOUND")

    campus = Campus(
        short_code=payload.short_code.value,
        name=payload.name,
        zone_id=payload.zone_id,
        status=payload.status.value,
        map_x=payload.map_x,
        map_y=payload.map_y,
    )
    db.add(campus)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="CAMPUS_CREATED",
        target_table="campuses",
        target_id=campus.id,
        payload_json={"short_code": campus.short_code, "status": campus.status},
    )
    await db.commit()
    await db.refresh(campus)
    return CampusOut.model_validate(campus)


async def update_campus(
    db: AsyncSession, campus_id: uuid.UUID, payload: CampusUpdate, admin: CurrentUser
) -> CampusOut:
    campus = await db.get(Campus, campus_id)
    if campus is None:
        raise NotFoundError(message="Không tìm thấy cơ sở", code="CAMPUS_NOT_FOUND")

    updates = payload.model_dump(exclude_unset=True)
    if (
        "zone_id" in updates
        and updates["zone_id"] is not None
        and await db.get(DeliveryZone, updates["zone_id"]) is None
    ):
        raise NotFoundError(message="Không tìm thấy vùng giao hàng", code="ZONE_NOT_FOUND")

    for field, value in updates.items():
        if field == "status" and isinstance(value, CampusStatus):
            setattr(campus, field, value.value)
        else:
            setattr(campus, field, value)

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="CAMPUS_UPDATED",
        target_table="campuses",
        target_id=campus.id,
        payload_json={k: str(v) if v is not None else None for k, v in updates.items()},
    )
    await db.commit()
    await db.refresh(campus)
    return CampusOut.model_validate(campus)


async def seed_default_lhu_campuses(db: AsyncSession, admin: CurrentUser) -> SeedCampusesResult:
    """Seed idempotent 2 vùng thử nghiệm (A, B) và đủ 9 điểm LHU (1-6, D, K, T)."""
    zones_created = 0
    zone_map: dict[str, uuid.UUID] = {}

    for code, name in _DEFAULT_LHU_ZONES:
        existing = (
            await db.execute(select(DeliveryZone).where(DeliveryZone.code == code))
        ).scalar_one_or_none()
        if existing is None:
            zone = DeliveryZone(code=code, name=name, is_active=True)
            db.add(zone)
            await db.flush()
            zone_map[code] = zone.id
            zones_created += 1
        else:
            zone_map[code] = existing.id

    campuses_created = 0
    for short_code, name, zone_code, status_val, map_x, map_y in _DEFAULT_LHU_CAMPUSES:
        existing_campus = (
            await db.execute(select(Campus).where(Campus.short_code == short_code))
        ).scalar_one_or_none()
        if existing_campus is None:
            campus = Campus(
                short_code=short_code,
                name=name,
                zone_id=zone_map.get(zone_code) if zone_code else None,
                status=status_val,
                map_x=map_x,
                map_y=map_y,
            )
            db.add(campus)
            campuses_created += 1

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="LHU_CAMPUSES_SEEDED",
        target_table="campuses",
        target_id="seed_default",
        payload_json={"zones_created": zones_created, "campuses_created": campuses_created},
    )
    await db.commit()

    total = len((await db.execute(select(Campus.id))).all())
    return SeedCampusesResult(
        zones_created=zones_created,
        campuses_created=campuses_created,
        total_campuses=total,
    )


async def list_pickup_locations(db: AsyncSession, campus_id: uuid.UUID) -> list[PickupLocationOut]:
    if await db.get(Campus, campus_id) is None:
        raise NotFoundError(message="Không tìm thấy cơ sở", code="CAMPUS_NOT_FOUND")
    rows = (
        (
            await db.execute(
                select(PickupLocation)
                .where(PickupLocation.campus_id == campus_id)
                .order_by(PickupLocation.building, PickupLocation.room_code)
            )
        )
        .scalars()
        .all()
    )
    return [PickupLocationOut.model_validate(row) for row in rows]


async def create_pickup_location(
    db: AsyncSession,
    campus_id: uuid.UUID,
    payload: PickupLocationCreate,
    admin: CurrentUser,
) -> PickupLocationOut:
    if await db.get(Campus, campus_id) is None:
        raise NotFoundError(message="Không tìm thấy cơ sở", code="CAMPUS_NOT_FOUND")

    dup = await db.execute(
        select(PickupLocation).where(
            PickupLocation.campus_id == campus_id,
            PickupLocation.building == payload.building.strip(),
            PickupLocation.room_code == payload.room_code,
        )
    )
    if dup.scalar_one_or_none() is not None:
        raise ConflictError(
            message=f"Phòng {payload.building}-{payload.room_code} đã tồn tại tại cơ sở này",
            code="LOCATION_EXISTS",
        )

    loc = PickupLocation(
        campus_id=campus_id,
        building=payload.building.strip(),
        room_code=payload.room_code,
        location_type=payload.location_type.value,
        delivery_enabled=bool(payload.delivery_enabled),
        drop_spot_note=payload.drop_spot_note,
        blocked_time_windows=[
            w.model_dump(exclude_none=True) for w in payload.blocked_time_windows
        ],
    )
    db.add(loc)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="PICKUP_LOCATION_CREATED",
        target_table="pickup_locations",
        target_id=loc.id,
        payload_json={
            "campus_id": str(campus_id),
            "room_code": loc.room_code,
            "type": loc.location_type,
            "delivery_enabled": loc.delivery_enabled,
        },
    )
    await db.commit()
    await db.refresh(loc)
    return PickupLocationOut.model_validate(loc)


async def update_pickup_location(
    db: AsyncSession,
    location_id: uuid.UUID,
    payload: PickupLocationUpdate,
    admin: CurrentUser,
) -> PickupLocationOut:
    loc = await db.get(PickupLocation, location_id)
    if loc is None:
        raise NotFoundError(message="Không tìm thấy phòng/điểm nhận", code="LOCATION_NOT_FOUND")

    updates = payload.model_dump(exclude_unset=True)
    effective_type = updates.get("location_type", PickupLocationType(loc.location_type))
    effective_enabled = updates.get("delivery_enabled", loc.delivery_enabled)
    effective_note = updates.get("drop_spot_note", loc.drop_spot_note)

    if (
        effective_type == PickupLocationType.LAB
        and effective_enabled
        and not (effective_note and str(effective_note).strip())
    ):
        raise BadRequestError(
            message="Phòng LAB cần ghi rõ drop_spot_note khi bật giao dự phòng",
            code="LAB_DROP_NOTE_REQUIRED",
        )

    for field, value in updates.items():
        if field == "location_type" and isinstance(value, PickupLocationType):
            setattr(loc, field, value.value)
        elif field == "blocked_time_windows" and value is not None:
            setattr(loc, field, [w.model_dump(exclude_none=True) for w in value])
        else:
            setattr(loc, field, value)

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="PICKUP_LOCATION_UPDATED",
        target_table="pickup_locations",
        target_id=loc.id,
        payload_json={"delivery_enabled": loc.delivery_enabled},
    )
    await db.commit()
    await db.refresh(loc)
    return PickupLocationOut.model_validate(loc)


async def check_location_eligibility(
    db: AsyncSession,
    location_id: uuid.UUID,
    at_time: str | None = None,
) -> LocationEligibilityOut:
    """Kiểm tra phòng hợp lệ để giao dự phòng (cơ sở ACTIVE, phòng mở, không trùng giờ khóa)."""
    loc = await db.get(PickupLocation, location_id)
    if loc is None:
        raise NotFoundError(message="Không tìm thấy phòng/điểm nhận", code="LOCATION_NOT_FOUND")

    campus = await db.get(Campus, loc.campus_id)
    if campus is None:
        raise NotFoundError(message="Không tìm thấy cơ sở", code="CAMPUS_NOT_FOUND")

    campus_code = CampusShortCode(campus.short_code)
    campus_status = CampusStatus(campus.status)

    if campus_status != CampusStatus.ACTIVE:
        return LocationEligibilityOut(
            eligible=False,
            campus_short_code=campus_code,
            campus_status=campus_status,
            room_code=loc.room_code,
            reason=f"Cơ sở {campus.short_code} hiện đang ở trạng thái {campus.status}",
        )

    if not loc.delivery_enabled:
        return LocationEligibilityOut(
            eligible=False,
            campus_short_code=campus_code,
            campus_status=campus_status,
            room_code=loc.room_code,
            reason=f"Phòng {loc.room_code} ({loc.location_type}) đang khóa giao dự phòng",
        )

    if at_time is not None:
        for window in loc.blocked_time_windows or []:
            start = str(window.get("start", ""))
            end = str(window.get("end", ""))
            if start <= at_time < end:
                note = window.get("reason") or f"Khóa giao khung {start}-{end}"
                return LocationEligibilityOut(
                    eligible=False,
                    campus_short_code=campus_code,
                    campus_status=campus_status,
                    room_code=loc.room_code,
                    reason=str(note),
                )

    return LocationEligibilityOut(
        eligible=True,
        campus_short_code=campus_code,
        campus_status=campus_status,
        room_code=loc.room_code,
        reason=None,
    )
