"""API Router cho module Auth (/api/v1/auth)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rate_limit import rate_limit_dependency
from app.core.rbac import CurrentUser, UserRole, get_current_user, require_roles
from app.modules.auth import service
from app.modules.auth.schemas import (
    AuthTokenResponse,
    GoogleOAuthLoginRequest,
    PasswordLoginRequest,
    RegisterRequest,
    UpdateProfileRequest,
    UserProfileOut,
    VerifyMemberRequest,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Auth"])

_auth_rate_limit = rate_limit_dependency(
    limit=get_settings().RATE_LIMIT_AUTH_PER_MIN,
    window_seconds=60,
    scope="auth",
)


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[AuthTokenResponse],
    dependencies=[Depends(_auth_rate_limit)],
)
async def register(
    request: Request,
    payload: RegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AuthTokenResponse]:
    data = await service.register_user(db, payload)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/login",
    response_model=ApiResponse[AuthTokenResponse],
    dependencies=[Depends(_auth_rate_limit)],
)
async def login(
    request: Request,
    payload: PasswordLoginRequest,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AuthTokenResponse]:
    data = await service.login_with_password(db, payload)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/google",
    response_model=ApiResponse[AuthTokenResponse],
    dependencies=[Depends(_auth_rate_limit)],
)
async def login_google(
    request: Request,
    payload: GoogleOAuthLoginRequest,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AuthTokenResponse]:
    data = await service.login_with_google(db, payload.id_token)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/me", response_model=ApiResponse[UserProfileOut])
async def read_me(
    request: Request,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[UserProfileOut]:
    profile = await service.get_user_profile(db, user.id)
    return ApiResponse(data=profile, request_id=getattr(request.state, "request_id", None))


@router.patch("/me", response_model=ApiResponse[UserProfileOut])
async def update_me(
    request: Request,
    payload: UpdateProfileRequest,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[UserProfileOut]:
    profile = await service.update_user_profile(db, user.id, payload)
    return ApiResponse(data=profile, request_id=getattr(request.state, "request_id", None))


@router.patch(
    "/users/{user_id}/verify",
    response_model=ApiResponse[UserProfileOut],
)
async def verify_member(
    request: Request,
    user_id: uuid.UUID,
    payload: VerifyMemberRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[UserProfileOut]:
    profile = await service.verify_lhu_member(
        db,
        admin=admin,
        target_user_id=user_id,
        payload=payload,
    )
    return ApiResponse(data=profile, request_id=getattr(request.state, "request_id", None))
