"""API Router cho Verified Reviews (/api/v1/reviews)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.feature_flags import require_feature_flag
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.reviews import service
from app.modules.reviews.models import ReviewStatus
from app.modules.reviews.schemas import (
    CreateReviewRequest,
    ProductReviewSummaryOut,
    ReviewOut,
    ReviewStatusUpdate,
)

router = APIRouter(prefix="/api/v1/reviews", tags=["Verified Reviews"])

_require_reviews = require_feature_flag("enable_reviews")


@router.get(
    "/products/{product_id}",
    response_model=ApiResponse[ProductReviewSummaryOut],
    dependencies=[Depends(_require_reviews)],
)
async def get_product_reviews(
    request: Request,
    product_id: uuid.UUID,
    limit: int = Query(default=30, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ProductReviewSummaryOut]:
    data = await service.list_product_reviews(db, product_id, limit=limit)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[ReviewOut],
    dependencies=[Depends(_require_reviews)],
)
async def create_review(
    request: Request,
    payload: CreateReviewRequest,
    customer: CurrentUser = Depends(require_roles(UserRole.CUSTOMER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ReviewOut]:
    data = await service.create_verified_review(db, payload, customer)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/admin", response_model=ApiResponse[list[ReviewOut]])
async def get_reviews_admin(
    request: Request,
    status_filter: ReviewStatus | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[ReviewOut]]:
    data = await service.list_reviews_admin(db, status_filter=status_filter, limit=limit)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/{review_id}/status", response_model=ApiResponse[ReviewOut])
async def patch_review_status(
    request: Request,
    review_id: uuid.UUID,
    payload: ReviewStatusUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ReviewOut]:
    data = await service.update_review_status(db, review_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
