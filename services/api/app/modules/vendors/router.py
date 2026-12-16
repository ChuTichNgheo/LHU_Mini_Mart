"""API Router cho module Vendors (/api/v1/vendors)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.vendors import service
from app.modules.vendors.models import VendorStatus, VendorType
from app.modules.vendors.schemas import (
    VendorCommissionHistoryOut,
    VendorCommissionUpdate,
    VendorComplianceOut,
    VendorComplianceUpdate,
    VendorCreate,
    VendorHybridModeUpdate,
    VendorOut,
    VendorPublicDetailOut,
    VendorStatusUpdate,
)

router = APIRouter(prefix="/api/v1/vendors", tags=["Vendors"])


@router.get("", response_model=ApiResponse[list[VendorOut]])
async def get_vendors(
    request: Request,
    zone_id: uuid.UUID | None = Query(default=None),
    vendor_status: VendorStatus | None = Query(default=None),
    vendor_type: VendorType | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[VendorOut]]:
    data = await service.list_vendors(
        db, zone_id=zone_id, vendor_status=vendor_status, vendor_type=vendor_type
    )
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[VendorOut],
)
async def create_vendor(
    request: Request,
    payload: VendorCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOut]:
    data = await service.create_vendor(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/by-slug/{slug}", response_model=ApiResponse[VendorPublicDetailOut])
async def get_vendor_by_slug(
    request: Request,
    slug: str,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorPublicDetailOut]:
    data = await service.get_vendor_by_slug(db, slug)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/{vendor_id}", response_model=ApiResponse[VendorOut])
async def get_vendor(
    request: Request,
    vendor_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOut]:
    data = await service.get_vendor(db, vendor_id)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/{vendor_id}/status", response_model=ApiResponse[VendorOut])
async def update_vendor_status(
    request: Request,
    vendor_id: uuid.UUID,
    payload: VendorStatusUpdate,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOut]:
    data = await service.update_vendor_status(db, vendor_id, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/{vendor_id}/confirmation-mode", response_model=ApiResponse[VendorOut])
async def update_hybrid_mode(
    request: Request,
    vendor_id: uuid.UUID,
    payload: VendorHybridModeUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOut]:
    data = await service.update_hybrid_confirmation_mode(db, vendor_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/{vendor_id}/commission", response_model=ApiResponse[VendorOut])
async def update_commission(
    request: Request,
    vendor_id: uuid.UUID,
    payload: VendorCommissionUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOut]:
    data = await service.update_commission_rate(db, vendor_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get(
    "/{vendor_id}/commission-history",
    response_model=ApiResponse[list[VendorCommissionHistoryOut]],
)
async def get_commission_history(
    request: Request,
    vendor_id: uuid.UUID,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[VendorCommissionHistoryOut]]:
    data = await service.list_commission_history(db, vendor_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/{vendor_id}/compliance", response_model=ApiResponse[VendorComplianceOut])
async def get_compliance(
    request: Request,
    vendor_id: uuid.UUID,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorComplianceOut]:
    data = await service.get_vendor_compliance(db, vendor_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.put("/{vendor_id}/compliance", response_model=ApiResponse[VendorComplianceOut])
async def upsert_compliance(
    request: Request,
    vendor_id: uuid.UUID,
    payload: VendorComplianceUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorComplianceOut]:
    data = await service.upsert_vendor_compliance(db, vendor_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
