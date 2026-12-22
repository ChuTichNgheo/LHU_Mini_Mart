"""API Router cho Góc Sinh Viên LHU (/api/v1/student-shops)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.feature_flags import require_feature_flag
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.catalog.schemas import ProductOut
from app.modules.orders.schemas import VendorOrderOut
from app.modules.student_shops import service
from app.modules.student_shops.schemas import (
    AdminModerateProductRequest,
    AdminReviewShopRequest,
    MyStudentShopOut,
    StudentProductSubmitRequest,
    StudentShopApplyRequest,
)
from app.modules.vendors.schemas import VendorCampusesUpdate, VendorOut

router = APIRouter(prefix="/api/v1/student-shops", tags=["Student Shops Marketplace"])

_require_student_shop = require_feature_flag("enable_student_shop")


@router.post(
    "/apply",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[VendorOut],
    dependencies=[Depends(_require_student_shop)],
)
async def apply_for_student_shop(
    request: Request,
    payload: StudentShopApplyRequest,
    actor: CurrentUser = Depends(
        require_roles(UserRole.CUSTOMER, UserRole.VENDOR, UserRole.SHIPPER, UserRole.ADMIN)
    ),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOut]:
    data = await service.apply_student_shop(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get(
    "/me",
    response_model=ApiResponse[MyStudentShopOut],
    dependencies=[Depends(_require_student_shop)],
)
async def get_my_shop(
    request: Request,
    actor: CurrentUser = Depends(
        require_roles(UserRole.CUSTOMER, UserRole.VENDOR, UserRole.SHIPPER, UserRole.ADMIN)
    ),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[MyStudentShopOut]:
    data = await service.get_my_student_shop(db, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.put(
    "/me/campuses",
    response_model=ApiResponse[VendorOut],
    dependencies=[Depends(_require_student_shop)],
)
async def update_my_shop_campuses(
    request: Request,
    payload: VendorCampusesUpdate,
    actor: CurrentUser = Depends(
        require_roles(UserRole.CUSTOMER, UserRole.VENDOR, UserRole.SHIPPER, UserRole.ADMIN)
    ),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOut]:
    data = await service.update_my_student_shop_campuses(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get(
    "/me/orders",
    response_model=ApiResponse[list[VendorOrderOut]],
    dependencies=[Depends(_require_student_shop)],
)
async def get_my_shop_orders(
    request: Request,
    actor: CurrentUser = Depends(
        require_roles(UserRole.CUSTOMER, UserRole.VENDOR, UserRole.SHIPPER, UserRole.ADMIN)
    ),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[VendorOrderOut]]:
    data = await service.list_my_student_shop_orders(db, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/products",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[ProductOut],
    dependencies=[Depends(_require_student_shop)],
)
async def submit_product(
    request: Request,
    payload: StudentProductSubmitRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ProductOut]:
    data = await service.submit_student_product(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/admin/pending-shops", response_model=ApiResponse[list[VendorOut]])
async def get_pending_shops(
    request: Request,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[VendorOut]]:
    data = await service.list_pending_student_shops(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/admin/shops/{vendor_id}/review", response_model=ApiResponse[VendorOut])
async def patch_review_shop(
    request: Request,
    vendor_id: uuid.UUID,
    payload: AdminReviewShopRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOut]:
    data = await service.review_student_shop(db, vendor_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/admin/pending-products", response_model=ApiResponse[list[ProductOut]])
async def get_pending_products(
    request: Request,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[ProductOut]]:
    data = await service.list_pending_student_products(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/admin/products/{product_id}/moderate", response_model=ApiResponse[ProductOut])
async def patch_moderate_product(
    request: Request,
    product_id: uuid.UUID,
    payload: AdminModerateProductRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ProductOut]:
    data = await service.moderate_student_product(db, product_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
