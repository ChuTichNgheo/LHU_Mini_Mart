"""API Router cho Blog SEO (/api/v1/blog) & Form liên hệ chống spam (/api/v1/contact)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.feature_flags import require_feature_flag
from app.core.rate_limit import get_client_ip, rate_limit_dependency
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.blog import service
from app.modules.blog.models import BlogCategorySlug
from app.modules.blog.schemas import (
    BlogPostCreate,
    BlogPostDetailOut,
    BlogPostSummaryOut,
    BlogPostUpdate,
    ContactMessageCreate,
    ContactMessageOut,
)

router = APIRouter(tags=["Blog & Contact"])

_contact_rate_limit = rate_limit_dependency(limit=5, window_seconds=60, scope="contact")
_require_blog_cms = require_feature_flag("enable_blog_cms")


@router.get(
    "/api/v1/blog/posts",
    response_model=ApiResponse[list[BlogPostSummaryOut]],
    dependencies=[Depends(_require_blog_cms)],
)
async def get_blog_posts(
    request: Request,
    category_slug: BlogCategorySlug | None = Query(default=None),
    q: str | None = Query(default=None, max_length=100),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[BlogPostSummaryOut]]:
    data = await service.list_posts(db, category_slug=category_slug, q=q)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get(
    "/api/v1/blog/posts/{slug}",
    response_model=ApiResponse[BlogPostDetailOut],
    dependencies=[Depends(_require_blog_cms)],
)
async def get_blog_post_detail(
    request: Request,
    slug: str,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[BlogPostDetailOut]:
    data = await service.get_post_by_slug(db, slug)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/api/v1/blog/posts",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[BlogPostDetailOut],
    dependencies=[Depends(_require_blog_cms)],
)
async def create_blog_post(
    request: Request,
    payload: BlogPostCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[BlogPostDetailOut]:
    data = await service.create_post(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch(
    "/api/v1/blog/posts/{post_id}",
    response_model=ApiResponse[BlogPostDetailOut],
    dependencies=[Depends(_require_blog_cms)],
)
async def update_blog_post(
    request: Request,
    post_id: uuid.UUID,
    payload: BlogPostUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[BlogPostDetailOut]:
    data = await service.update_post(db, post_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/api/v1/contact",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[ContactMessageOut],
    dependencies=[Depends(_contact_rate_limit)],
)
async def submit_contact(
    request: Request,
    payload: ContactMessageCreate,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ContactMessageOut]:
    client_ip = get_client_ip(request, get_settings().TRUST_PROXY_HEADERS)
    data = await service.submit_contact_message(db, payload, client_ip)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/api/v1/contact/messages", response_model=ApiResponse[list[ContactMessageOut]])
async def list_contacts(
    request: Request,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[ContactMessageOut]]:
    data = await service.list_contact_messages(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
