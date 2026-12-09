"""API Router cho module Campuses (/api/v1/campuses)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.campuses import service
from app.modules.campuses.models import CampusStatus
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

router = APIRouter(prefix="/api/v1/campuses", tags=["Campuses"])


@router.get("/zones", response_model=ApiResponse[list[DeliveryZoneOut]])
async def get_zones(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[DeliveryZoneOut]]:
    data = await service.list_zones(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/zones",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[DeliveryZoneOut],
)
async def create_zone(
    request: Request,
    payload: DeliveryZoneCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[DeliveryZoneOut]:
    data = await service.create_zone(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("", response_model=ApiResponse[list[CampusOut]])
async def get_campuses(
    request: Request,
    campus_status: CampusStatus | None = Query(default=None, alias="status"),
    zone_id: uuid.UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[CampusOut]]:
    data = await service.list_campuses(db, status=campus_status, zone_id=zone_id)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[CampusOut],
)
async def create_campus(
    request: Request,
    payload: CampusCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[CampusOut]:
    data = await service.create_campus(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/seed-default", response_model=ApiResponse[SeedCampusesResult])
async def seed_default_campuses(
    request: Request,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SeedCampusesResult]:
    data = await service.seed_default_lhu_campuses(db, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/{campus_id}", response_model=ApiResponse[CampusOut])
async def update_campus(
    request: Request,
    campus_id: uuid.UUID,
    payload: CampusUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[CampusOut]:
    data = await service.update_campus(db, campus_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/{campus_id}/locations", response_model=ApiResponse[list[PickupLocationOut]])
async def get_pickup_locations(
    request: Request,
    campus_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[PickupLocationOut]]:
    data = await service.list_pickup_locations(db, campus_id)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/{campus_id}/locations",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[PickupLocationOut],
)
async def create_pickup_location(
    request: Request,
    campus_id: uuid.UUID,
    payload: PickupLocationCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PickupLocationOut]:
    data = await service.create_pickup_location(db, campus_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/locations/{location_id}", response_model=ApiResponse[PickupLocationOut])
async def update_pickup_location(
    request: Request,
    location_id: uuid.UUID,
    payload: PickupLocationUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PickupLocationOut]:
    data = await service.update_pickup_location(db, location_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get(
    "/locations/{location_id}/eligibility",
    response_model=ApiResponse[LocationEligibilityOut],
)
async def check_location_eligibility(
    request: Request,
    location_id: uuid.UUID,
    at_time: str | None = Query(
        default=None,
        pattern=r"^([01]\d|2[0-3]):[0-5]\d$",
        description="Giờ kiểm tra theo định dạng HH:mm (24h)",
    ),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[LocationEligibilityOut]:
    data = await service.check_location_eligibility(db, location_id, at_time=at_time)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
