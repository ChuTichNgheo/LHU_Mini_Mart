"""Nghiệp vụ quản lý 9 địa điểm LHU (Campus-First), ghim bản đồ & phòng giao dự phòng."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.cache_sync import invalidate_campuses_cache, trigger_customer_revalidate
from app.core.config import Settings, get_settings
from app.core.database import db_manager
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.events import OPS_LIVE_CHANNEL, event_bus
from app.core.geo import MapPinUpdate, validate_wgs84_pair
from app.core.rbac import CurrentUser
from app.modules.campuses.models import (
    Campus,
    CampusShortCode,
    CampusStatus,
    PickupLocation,
    PickupLocationType,
)
from app.modules.campuses.schemas import (
    CampusBulkStatusUpdate,
    CampusCreate,
    CampusOut,
    CampusUpdate,
    LocationEligibilityOut,
    PickupLocationCreate,
    PickupLocationOut,
    PickupLocationUpdate,
    SeedCampusesResult,
)

# 9 địa điểm chuẩn hóa của Đại học Lạc Hồng (mặc định chưa gắn ghim: is_pinned=False, tọa độ NULL)
_DEFAULT_LHU_CAMPUSES: tuple[tuple[str, str, str], ...] = (
    ("1", "Cơ sở 1 — Trụ sở chính (Huỳnh Văn Nghệ)", "ACTIVE"),
    ("2", "Cơ sở 2 — Khoa Công nghệ Thông tin", "ACTIVE"),
    ("3", "Cơ sở 3 — Bửu Long", "ACTIVE"),
    ("4", "Cơ sở 4 — Đại học Lạc Hồng", "LOCKED"),
    ("5", "Cơ sở 5 — Đại học Lạc Hồng", "LOCKED"),
    ("6", "Cơ sở 6 — Đại học Lạc Hồng", "LOCKED"),
    ("D", "Cơ sở Dược (Khoa Dược LHU)", "ACTIVE"),
    ("K", "Ký túc xá Sinh viên LHU (KTX)", "ACTIVE"),
    ("T", "Trung tâm Giáo dục Thể chất (GDTC)", "COMING_SOON"),
)


async def list_campuses(
    db: AsyncSession,
    *,
    status: CampusStatus | None = None,
    is_pinned: bool | None = None,
) -> list[CampusOut]:
    stmt = select(Campus).order_by(Campus.short_code)
    if status is not None:
        stmt = stmt.where(Campus.status == status.value)
    if is_pinned is not None:
        stmt = stmt.where(Campus.is_pinned.is_(is_pinned))
    rows = (await db.execute(stmt)).scalars().all()
    return [CampusOut.model_validate(row) for row in rows]


async def create_campus(db: AsyncSession, payload: CampusCreate, admin: CurrentUser) -> CampusOut:
    existing = await db.execute(select(Campus).where(Campus.short_code == payload.short_code.value))
    if existing.scalar_one_or_none() is not None:
        raise ConflictError(
            message=f"Mã cơ sở {payload.short_code.value} đã tồn tại",
            code="CAMPUS_EXISTS",
        )

    campus = Campus(
        short_code=payload.short_code.value,
        name=payload.name.strip(),
        status=payload.status.value,
        map_x=payload.map_x,
        map_y=payload.map_y,
        is_pinned=payload.is_pinned,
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
        payload_json={
            "short_code": campus.short_code,
            "status": campus.status,
            "is_pinned": campus.is_pinned,
        },
    )
    await db.commit()
    await db.refresh(campus)
    await invalidate_campuses_cache()
    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "CAMPUS_UPDATED",
        {
            "campus_id": str(campus.id),
            "short_code": campus.short_code,
            "status": campus.status,
            "action": "CAMPUS_CREATED",
        },
    )
    await trigger_customer_revalidate(
        ["/", "/map", "/checkout", f"/co-so/{campus.short_code.lower()}"],
        tags=["campuses"],
    )
    return CampusOut.model_validate(campus)


async def update_campus(
    db: AsyncSession, campus_id: uuid.UUID, payload: CampusUpdate, admin: CurrentUser
) -> CampusOut:
    campus = await db.get(Campus, campus_id)
    if campus is None:
        raise NotFoundError(message="Không tìm thấy cơ sở", code="CAMPUS_NOT_FOUND")

    updates = payload.model_dump(exclude_unset=True)
    effective_x = updates.get("map_x", campus.map_x)
    effective_y = updates.get("map_y", campus.map_y)
    effective_pinned = updates.get("is_pinned", campus.is_pinned)
    try:
        validate_wgs84_pair(effective_x, effective_y, is_pinned=bool(effective_pinned))
    except ValueError as exc:
        raise BadRequestError(message=str(exc), code="INVALID_COORDINATES") from exc

    for field, value in updates.items():
        if field == "status" and isinstance(value, CampusStatus):
            setattr(campus, field, value.value)
        elif field == "name" and isinstance(value, str):
            setattr(campus, field, value.strip())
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
    await invalidate_campuses_cache()
    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "CAMPUS_UPDATED",
        {
            "campus_id": str(campus.id),
            "short_code": campus.short_code,
            "status": campus.status,
            "action": "CAMPUS_UPDATED",
        },
    )
    await trigger_customer_revalidate(
        ["/", "/map", "/checkout", f"/co-so/{campus.short_code.lower()}"],
        tags=["campuses"],
    )
    return CampusOut.model_validate(campus)


async def bulk_update_campus_status(
    db: AsyncSession, payload: CampusBulkStatusUpdate, admin: CurrentUser
) -> list[CampusOut]:
    """Cập nhật hàng loạt trạng thái (ACTIVE / LOCKED / COMING_SOON) cho nhiều cơ sở."""
    unique_ids = list(dict.fromkeys(payload.campus_ids))
    rows = (
        (
            await db.execute(
                select(Campus).where(Campus.id.in_(unique_ids)).order_by(Campus.short_code)
            )
        )
        .scalars()
        .all()
    )
    found_ids = {row.id for row in rows}
    missing = [str(cid) for cid in unique_ids if cid not in found_ids]
    if missing:
        raise NotFoundError(
            message=f"Không tìm thấy cơ sở: {', '.join(missing)}",
            code="CAMPUS_NOT_FOUND",
        )

    changes: list[dict[str, str]] = []
    for campus in rows:
        prev = campus.status
        campus.status = payload.status.value
        changes.append(
            {
                "campus_id": str(campus.id),
                "short_code": campus.short_code,
                "from": prev,
                "to": campus.status,
            }
        )

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="CAMPUS_BULK_STATUS_UPDATED",
        target_table="campuses",
        target_id="bulk",
        payload_json={"status": payload.status.value, "changes": changes},
    )
    await db.commit()
    for campus in rows:
        await db.refresh(campus)
    await invalidate_campuses_cache()
    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "CAMPUS_UPDATED",
        {
            "action": "CAMPUS_BULK_STATUS_UPDATED",
            "status": payload.status.value,
            "campus_ids": [str(c.id) for c in rows],
        },
    )
    await trigger_customer_revalidate(
        ["/", "/map", "/checkout", *[f"/co-so/{c.short_code.lower()}" for c in rows]],
        tags=["campuses"],
    )
    return [CampusOut.model_validate(row) for row in rows]


async def update_campus_pin(
    db: AsyncSession, campus_id: uuid.UUID, payload: MapPinUpdate, admin: CurrentUser
) -> CampusOut:
    """Cập nhật tọa độ ghim WGS84 (map_x = lng, map_y = lat) và cờ is_pinned cho cơ sở."""
    campus = await db.get(Campus, campus_id)
    if campus is None:
        raise NotFoundError(message="Không tìm thấy cơ sở", code="CAMPUS_NOT_FOUND")

    campus.map_x = payload.map_x
    campus.map_y = payload.map_y
    campus.is_pinned = payload.is_pinned

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="CAMPUS_PIN_UPDATED",
        target_table="campuses",
        target_id=campus.id,
        payload_json={
            "short_code": campus.short_code,
            "map_x": campus.map_x,
            "map_y": campus.map_y,
            "is_pinned": campus.is_pinned,
        },
    )
    await db.commit()
    await db.refresh(campus)
    await invalidate_campuses_cache()
    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "CAMPUS_UPDATED",
        {
            "campus_id": str(campus.id),
            "short_code": campus.short_code,
            "status": campus.status,
            "action": "CAMPUS_PIN_UPDATED",
        },
    )
    return CampusOut.model_validate(campus)


async def _insert_missing_default_campuses(db: AsyncSession) -> int:
    campuses_created = 0
    for short_code, name, status_val in _DEFAULT_LHU_CAMPUSES:
        existing_campus = (
            await db.execute(select(Campus).where(Campus.short_code == short_code))
        ).scalar_one_or_none()
        if existing_campus is None:
            campus = Campus(
                short_code=short_code,
                name=name,
                status=status_val,
                map_x=None,
                map_y=None,
                is_pinned=False,
            )
            db.add(campus)
            campuses_created += 1
    return campuses_created


async def ensure_default_campuses(
    settings: Settings | None = None,
    *,
    session: AsyncSession | None = None,
) -> SeedCampusesResult:
    """Đảm bảo 9 cơ sở LHU mặc định luôn tồn tại khi khởi động (idempotent, không ghi đè)."""
    _ = settings or get_settings()

    async def _run(db: AsyncSession) -> SeedCampusesResult:
        campuses_created = await _insert_missing_default_campuses(db)
        if campuses_created > 0:
            await db.commit()
            await invalidate_campuses_cache()
        total = len((await db.execute(select(Campus.id))).all())
        return SeedCampusesResult(campuses_created=campuses_created, total_campuses=total)

    if session is not None:
        return await _run(session)

    async with db_manager.session_factory() as db:
        return await _run(db)


async def seed_default_lhu_campuses(db: AsyncSession, admin: CurrentUser) -> SeedCampusesResult:
    """Seed idempotent đủ 9 điểm LHU (1-6, D, K, T) theo kiến trúc Campus-First (không còn Zone)."""
    campuses_created = await _insert_missing_default_campuses(db)

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="LHU_CAMPUSES_SEEDED",
        target_table="campuses",
        target_id="seed_default",
        payload_json={"campuses_created": campuses_created},
    )
    await db.commit()
    await invalidate_campuses_cache()
    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "CAMPUS_UPDATED",
        {"action": "LHU_CAMPUSES_SEEDED", "campuses_created": campuses_created},
    )
    await trigger_customer_revalidate(["/", "/map", "/checkout"], tags=["campuses"])

    total = len((await db.execute(select(Campus.id))).all())
    return SeedCampusesResult(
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
    await invalidate_campuses_cache()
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
    await invalidate_campuses_cache()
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
