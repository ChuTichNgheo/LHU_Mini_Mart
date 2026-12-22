"""API Router cho module Auth (/api/v1/auth)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rate_limit import get_client_ip, rate_limit_dependency
from app.core.rbac import CurrentUser, UserRole, get_current_user, require_roles
from app.core.security import create_self_hosted_captcha_challenge
from app.modules.auth import service
from app.modules.auth.schemas import (
    AdminCreateStaffUserOut,
    AdminCreateStaffUserRequest,
    AdminResetUserPasswordOut,
    AdminResetUserPasswordRequest,
    AdminUpdateUserStatusRequest,
    AdminUserAccountOut,
    AuthPublicConfigOut,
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

_captcha_rate_limit = rate_limit_dependency(
    limit=30,
    window_seconds=60,
    scope="captcha",
)


@router.get("/config", response_model=ApiResponse[AuthPublicConfigOut])
async def get_auth_config(request: Request) -> ApiResponse[AuthPublicConfigOut]:
    """Trả về cấu hình xác thực công khai (Google OAuth, Captcha, chính sách khóa brute-force)."""
    cfg = get_settings()
    google_client_id = cfg.GOOGLE_CLIENT_ID.strip() or None
    data = AuthPublicConfigOut(
        google_oauth_enabled=bool(google_client_id),
        google_client_id=google_client_id,
        captcha_provider=cfg.effective_captcha_provider,
        captcha_required_after_failures=cfg.CAPTCHA_REQUIRED_AFTER_FAILURES,
        max_failed_login_attempts=service.MAX_FAILED_LOGIN_ATTEMPTS,
        account_lockout_minutes=service.ACCOUNT_LOCKOUT_MINUTES,
    )
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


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


class CaptchaChallengeOut(BaseModel):
    provider: str
    question: str
    challenge_token: str
    expires_in_seconds: int


@router.get(
    "/captcha/challenge",
    response_model=ApiResponse[CaptchaChallengeOut],
    dependencies=[Depends(_captcha_rate_limit)],
)
async def get_captcha_challenge(request: Request) -> ApiResponse[CaptchaChallengeOut]:
    """Cấp thử thách Captcha tự lưu trữ (HMAC-SHA256) khi đăng nhập sai nhiều lần."""
    challenge = create_self_hosted_captcha_challenge()
    data = CaptchaChallengeOut(
        provider=challenge.provider,
        question=challenge.question,
        challenge_token=challenge.challenge_token,
        expires_in_seconds=challenge.expires_in_seconds,
    )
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
    cfg = get_settings()
    remote_ip = get_client_ip(request, cfg.TRUST_PROXY_HEADERS)
    data = await service.login_with_password(db, payload, remote_ip=remote_ip, settings=cfg)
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


@router.get("/admin/users", response_model=ApiResponse[list[AdminUserAccountOut]])
async def list_staff_users(
    request: Request,
    role: UserRole | None = Query(default=None),
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[AdminUserAccountOut]]:
    data = await service.list_admin_users(db, role=role)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/admin/users",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[AdminCreateStaffUserOut],
)
async def create_staff_user(
    request: Request,
    payload: AdminCreateStaffUserRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AdminCreateStaffUserOut]:
    data = await service.create_staff_user(db, admin=admin, payload=payload)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch(
    "/admin/users/{user_id}/status",
    response_model=ApiResponse[AdminUserAccountOut],
)
async def update_staff_user_status(
    request: Request,
    user_id: uuid.UUID,
    payload: AdminUpdateUserStatusRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AdminUserAccountOut]:
    data = await service.update_user_account_status(
        db,
        admin=admin,
        target_user_id=user_id,
        payload=payload,
    )
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/admin/users/{user_id}/reset-password",
    response_model=ApiResponse[AdminResetUserPasswordOut],
)
async def reset_staff_user_password(
    request: Request,
    user_id: uuid.UUID,
    payload: AdminResetUserPasswordRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AdminResetUserPasswordOut]:
    data = await service.reset_user_account_password(
        db,
        admin=admin,
        target_user_id=user_id,
        payload=payload,
    )
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
