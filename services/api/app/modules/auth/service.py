"""Nghiệp vụ xác thực: Đăng ký, Đăng nhập chống brute-force, Google OAuth & Xác minh LHU."""

from __future__ import annotations

import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.config import Settings, get_settings
from app.core.errors import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    TooManyRequestsError,
    UnauthorizedError,
)
from app.core.rbac import CurrentUser, UserRole
from app.core.security import (
    create_access_token,
    hash_password,
    verify_captcha_token,
    verify_password,
)
from app.modules.auth.models import LhuVerifiedStatus, User
from app.modules.auth.schemas import (
    AdminCreateStaffUserOut,
    AdminCreateStaffUserRequest,
    AdminResetUserPasswordOut,
    AdminResetUserPasswordRequest,
    AdminUpdateUserStatusRequest,
    AdminUserAccountOut,
    AuthTokenResponse,
    PasswordLoginRequest,
    RegisterRequest,
    UpdateProfileRequest,
    UserProfileOut,
    VerifyMemberRequest,
)
from app.modules.campuses.models import Campus

MAX_FAILED_LOGIN_ATTEMPTS = 5
ACCOUNT_LOCKOUT_MINUTES = 15

# Hash giả dùng khi không tìm thấy email để chống timing attack dò tài khoản
_DUMMY_ARGON2_HASH = hash_password("Dummy#LhuTimingGuard2026!")


@dataclass(frozen=True, slots=True)
class GoogleIdentity:
    sub: str
    email: str
    full_name: str
    email_verified: bool


async def verify_google_id_token(id_token: str, settings: Settings | None = None) -> GoogleIdentity:
    """Xác thực Google OAuth ID token trực tiếp với Google tokeninfo endpoint."""
    cfg = settings or get_settings()
    if not cfg.GOOGLE_CLIENT_ID:
        raise BadRequestError(
            message="Đăng nhập Google OAuth chưa được cấu hình GOOGLE_CLIENT_ID ở server",
            code="GOOGLE_OAUTH_NOT_CONFIGURED",
        )

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": id_token},
            )
    except httpx.HTTPError as exc:
        raise UnauthorizedError(
            message="Không thể kết nối máy chủ xác thực Google",
            code="GOOGLE_VERIFY_FAILED",
        ) from exc

    if resp.status_code != 200:
        raise UnauthorizedError(
            message="Google ID token không hợp lệ hoặc đã hết hạn",
            code="INVALID_GOOGLE_TOKEN",
        )

    data = resp.json()
    if data.get("aud") != cfg.GOOGLE_CLIENT_ID:
        raise UnauthorizedError(
            message="Google ID token không thuộc ứng dụng LHU Mini Mart",
            code="GOOGLE_AUDIENCE_MISMATCH",
        )

    email_verified = str(data.get("email_verified", "")).lower() == "true"
    if not email_verified or not data.get("email") or not data.get("sub"):
        raise UnauthorizedError(
            message="Tài khoản Google chưa xác minh email",
            code="GOOGLE_EMAIL_UNVERIFIED",
        )

    email = str(data["email"]).strip().lower()
    full_name = str(data.get("name") or email.split("@")[0]).strip()[:120]
    return GoogleIdentity(
        sub=str(data["sub"]),
        email=email,
        full_name=full_name,
        email_verified=True,
    )


def _issue_token_response(user: User, settings: Settings | None = None) -> AuthTokenResponse:
    token, expires_in = create_access_token(
        subject=user.id,
        role=user.role,
        email=user.email,
        settings=settings,
    )
    return AuthTokenResponse(
        access_token=token,
        expires_in_seconds=expires_in,
        user=UserProfileOut.model_validate(user),
    )


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


async def register_user(db: AsyncSession, payload: RegisterRequest) -> AuthTokenResponse:
    existing = await db.execute(select(User).where(User.email == payload.email))
    if existing.scalar_one_or_none() is not None:
        raise ConflictError(
            message="Email này đã được đăng ký tài khoản",
            code="EMAIL_ALREADY_EXISTS",
        )

    if payload.default_campus_id is not None:
        campus = await db.get(Campus, payload.default_campus_id)
        if campus is None:
            raise BadRequestError(
                message="Cơ sở mặc định không tồn tại",
                code="INVALID_CAMPUS",
            )

    # Tự đăng ký luôn gán vai trò CUSTOMER (chống leo thang đặc quyền)
    initial_verified = (
        LhuVerifiedStatus.PENDING.value
        if payload.member_code or payload.email.endswith("@lhu.edu.vn")
        else LhuVerifiedStatus.UNVERIFIED.value
    )
    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        member_code=payload.member_code,
        phone=payload.phone,
        default_campus_id=payload.default_campus_id,
        role=UserRole.CUSTOMER.value,
        lhu_verified_status=initial_verified,
    )
    db.add(user)
    await db.flush()

    await record_audit_log(
        db,
        actor_id=user.id,
        actor_role=user.role,
        action="USER_REGISTERED",
        target_table="users",
        target_id=user.id,
        payload_json={"email": user.email},
    )
    await db.commit()
    await db.refresh(user)
    return _issue_token_response(user)


async def login_with_password(
    db: AsyncSession,
    payload: PasswordLoginRequest,
    *,
    remote_ip: str | None = None,
    settings: Settings | None = None,
) -> AuthTokenResponse:
    cfg = settings or get_settings()
    result = await db.execute(select(User).where(User.email == payload.email))
    user = result.scalar_one_or_none()

    if user is None:
        # Chạy verify giả để giữ thời gian phản hồi đồng nhất
        verify_password(payload.password, _DUMMY_ARGON2_HASH)
        raise UnauthorizedError(
            message="Email hoặc mật khẩu không chính xác",
            code="INVALID_CREDENTIALS",
        )

    if not user.is_active:
        raise UnauthorizedError(
            message="Tài khoản đã bị vô hiệu hóa, vui lòng liên hệ quản trị viên",
            code="ACCOUNT_DISABLED",
        )

    now = datetime.now(UTC)
    if user.locked_until is not None and _as_utc(user.locked_until) > now:
        remaining = max(1, int((_as_utc(user.locked_until) - now).total_seconds()))
        remaining_mins = max(1, (remaining + 59) // 60)
        raise TooManyRequestsError(
            retry_after_seconds=remaining,
            message=(
                f"Tài khoản đang bị tạm khóa do nhập sai "
                f"{MAX_FAILED_LOGIN_ATTEMPTS} lần liên tiếp. "
                f"Vui lòng thử lại sau {remaining_mins} phút ({remaining} giây)."
            ),
            code="ACCOUNT_LOCKED",
            details={
                "remaining_seconds": remaining,
                "remaining_minutes": remaining_mins,
                "failed_attempts": user.failed_login_attempts,
                "max_attempts": MAX_FAILED_LOGIN_ATTEMPTS,
            },
        )

    # Bắt buộc xác minh Captcha sau khi đăng nhập sai >= ngưỡng cấu hình (TC 8)
    if user.failed_login_attempts >= cfg.CAPTCHA_REQUIRED_AFTER_FAILURES:
        await verify_captcha_token(
            payload.captcha_token,
            remote_ip=remote_ip,
            settings=cfg,
        )

    if not user.password_hash or not verify_password(payload.password, user.password_hash):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= MAX_FAILED_LOGIN_ATTEMPTS:
            user.locked_until = now + timedelta(minutes=ACCOUNT_LOCKOUT_MINUTES)
            await record_audit_log(
                db,
                actor_id=user.id,
                actor_role=user.role,
                action="ACCOUNT_LOCKED_BRUTE_FORCE",
                target_table="users",
                target_id=user.id,
                payload_json={"failed_attempts": user.failed_login_attempts},
            )
            await db.commit()
            raise UnauthorizedError(
                message=(
                    f"Sai mật khẩu {user.failed_login_attempts}/{MAX_FAILED_LOGIN_ATTEMPTS} "
                    f"lần liên tiếp. Tài khoản đã bị tạm khóa trong {ACCOUNT_LOCKOUT_MINUTES} phút."
                ),
                code="INVALID_CREDENTIALS",
                details={
                    "failed_attempts": user.failed_login_attempts,
                    "max_attempts": MAX_FAILED_LOGIN_ATTEMPTS,
                    "remaining_attempts": 0,
                    "locked": True,
                    "locked_minutes": ACCOUNT_LOCKOUT_MINUTES,
                    "captcha_required": False,
                },
            )

        await db.commit()
        remaining_attempts = MAX_FAILED_LOGIN_ATTEMPTS - user.failed_login_attempts
        captcha_required = (
            user.failed_login_attempts >= cfg.CAPTCHA_REQUIRED_AFTER_FAILURES
            and cfg.effective_captcha_provider != "disabled"
        )
        raise UnauthorizedError(
            message=(
                f"Email hoặc mật khẩu không chính xác "
                f"(sai {user.failed_login_attempts}/{MAX_FAILED_LOGIN_ATTEMPTS} lần, "
                f"còn {remaining_attempts} lần thử)."
            ),
            code="INVALID_CREDENTIALS",
            details={
                "failed_attempts": user.failed_login_attempts,
                "max_attempts": MAX_FAILED_LOGIN_ATTEMPTS,
                "remaining_attempts": remaining_attempts,
                "locked": False,
                "captcha_required": captcha_required,
            },
        )

    # Đăng nhập thành công -> reset bộ đếm sai
    if user.failed_login_attempts > 0 or user.locked_until is not None:
        user.failed_login_attempts = 0
        user.locked_until = None
        await db.commit()
        await db.refresh(user)

    return _issue_token_response(user)


async def login_with_google(
    db: AsyncSession, id_token: str, settings: Settings | None = None
) -> AuthTokenResponse:
    identity = await verify_google_id_token(id_token, settings=settings)

    result = await db.execute(select(User).where(User.google_sub == identity.sub))
    user = result.scalar_one_or_none()

    if user is None:
        by_email = await db.execute(select(User).where(User.email == identity.email))
        user = by_email.scalar_one_or_none()
        if user is not None:
            user.google_sub = identity.sub
        else:
            initial_verified = (
                LhuVerifiedStatus.VERIFIED.value
                if identity.email.endswith("@lhu.edu.vn")
                else LhuVerifiedStatus.UNVERIFIED.value
            )
            user = User(
                google_sub=identity.sub,
                email=identity.email,
                full_name=identity.full_name,
                role=UserRole.CUSTOMER.value,
                lhu_verified_status=initial_verified,
            )
            db.add(user)
            await db.flush()
            await record_audit_log(
                db,
                actor_id=user.id,
                actor_role=user.role,
                action="USER_REGISTERED_GOOGLE",
                target_table="users",
                target_id=user.id,
                payload_json={"email": user.email},
            )

    if not user.is_active:
        raise UnauthorizedError(
            message="Tài khoản đã bị vô hiệu hóa",
            code="ACCOUNT_DISABLED",
        )

    await db.commit()
    await db.refresh(user)
    return _issue_token_response(user, settings=settings)


async def get_user_profile(db: AsyncSession, user_id: uuid.UUID) -> UserProfileOut:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError(message="Không tìm thấy người dùng", code="USER_NOT_FOUND")
    if not user.is_active:
        raise UnauthorizedError(
            message="Tài khoản đã bị vô hiệu hóa, vui lòng liên hệ quản trị viên",
            code="ACCOUNT_DISABLED",
        )
    return UserProfileOut.model_validate(user)


async def update_user_profile(
    db: AsyncSession, user_id: uuid.UUID, payload: UpdateProfileRequest
) -> UserProfileOut:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError(message="Không tìm thấy người dùng", code="USER_NOT_FOUND")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(user, field, value)

    if (
        "member_code" in updates
        and updates["member_code"]
        and user.lhu_verified_status == LhuVerifiedStatus.UNVERIFIED.value
    ):
        user.lhu_verified_status = LhuVerifiedStatus.PENDING.value

    await db.commit()
    await db.refresh(user)
    return UserProfileOut.model_validate(user)


async def verify_lhu_member(
    db: AsyncSession,
    *,
    admin: CurrentUser,
    target_user_id: uuid.UUID,
    payload: VerifyMemberRequest,
) -> UserProfileOut:
    user = await db.get(User, target_user_id)
    if user is None:
        raise NotFoundError(message="Không tìm thấy người dùng", code="USER_NOT_FOUND")

    previous_status = user.lhu_verified_status
    user.lhu_verified_status = payload.lhu_verified_status.value

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="USER_LHU_VERIFICATION_UPDATED",
        target_table="users",
        target_id=user.id,
        payload_json={
            "from": previous_status,
            "to": user.lhu_verified_status,
            "note": payload.note,
        },
    )
    await db.commit()
    await db.refresh(user)
    return UserProfileOut.model_validate(user)


def _generate_strong_staff_password(length: int = 14) -> str:
    upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
    lower = "abcdefghijkmnopqrstuvwxyz"
    digits = "23456789"
    specials = "@#$%!"
    pool = upper + lower + digits + specials
    chars = [
        secrets.choice(upper),
        secrets.choice(lower),
        secrets.choice(digits),
        secrets.choice(specials),
        *(secrets.choice(pool) for _ in range(max(4, length - 4))),
    ]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


async def list_admin_users(
    db: AsyncSession, *, role: UserRole | None = None
) -> list[AdminUserAccountOut]:
    stmt = select(User).order_by(User.created_at.desc())
    if role is not None:
        stmt = stmt.where(User.role == role.value)
    rows = list((await db.execute(stmt)).scalars().all())
    return [AdminUserAccountOut.model_validate(u) for u in rows]


async def create_staff_user(
    db: AsyncSession,
    *,
    admin: CurrentUser,
    payload: AdminCreateStaffUserRequest,
) -> AdminCreateStaffUserOut:
    existing = (
        await db.execute(select(User).where(User.email == payload.email))
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(
            message="Email này đã được đăng ký tài khoản",
            code="EMAIL_ALREADY_EXISTS",
        )

    issued_password = (
        payload.password.strip()
        if payload.password and payload.password.strip()
        else _generate_strong_staff_password()
    )
    user = User(
        email=payload.email,
        password_hash=hash_password(issued_password),
        full_name=payload.full_name,
        phone=payload.phone,
        role=payload.role.value,
        lhu_verified_status=LhuVerifiedStatus.VERIFIED.value,
        is_active=True,
    )
    db.add(user)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="STAFF_USER_CREATED",
        target_table="users",
        target_id=user.id,
        payload_json={"email": user.email, "role": user.role},
    )
    await db.commit()
    await db.refresh(user)
    return AdminCreateStaffUserOut(
        account=AdminUserAccountOut.model_validate(user),
        issued_password=issued_password,
    )


async def update_user_account_status(
    db: AsyncSession,
    *,
    admin: CurrentUser,
    target_user_id: uuid.UUID,
    payload: AdminUpdateUserStatusRequest,
) -> AdminUserAccountOut:
    user = await db.get(User, target_user_id)
    if user is None:
        raise NotFoundError(message="Không tìm thấy người dùng", code="USER_NOT_FOUND")
    if user.id == admin.id and not payload.is_active:
        raise ForbiddenError(
            message="Không thể tự khóa tài khoản quản trị đang đăng nhập",
            code="CANNOT_LOCK_SELF",
        )
    if user.role == UserRole.ADMIN.value and not payload.is_active:
        raise ForbiddenError(
            message="Không thể khóa tài khoản Super Admin",
            code="CANNOT_LOCK_ADMIN",
        )

    previous_active = user.is_active
    user.is_active = payload.is_active
    if payload.is_active:
        user.failed_login_attempts = 0
        user.locked_until = None

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="USER_ACCOUNT_UNLOCKED" if payload.is_active else "USER_ACCOUNT_LOCKED",
        target_table="users",
        target_id=user.id,
        payload_json={
            "email": user.email,
            "role": user.role,
            "from_active": previous_active,
            "to_active": user.is_active,
            "reason": payload.reason,
        },
    )
    await db.commit()
    await db.refresh(user)
    return AdminUserAccountOut.model_validate(user)


async def reset_user_account_password(
    db: AsyncSession,
    *,
    admin: CurrentUser,
    target_user_id: uuid.UUID,
    payload: AdminResetUserPasswordRequest,
) -> AdminResetUserPasswordOut:
    user = await db.get(User, target_user_id)
    if user is None:
        raise NotFoundError(message="Không tìm thấy người dùng", code="USER_NOT_FOUND")
    if user.role == UserRole.ADMIN.value and user.id != admin.id:
        raise ForbiddenError(
            message="Không thể đặt lại mật khẩu của tài khoản Admin khác",
            code="CANNOT_RESET_OTHER_ADMIN",
        )

    issued_password = (
        payload.new_password.strip()
        if payload.new_password and payload.new_password.strip()
        else _generate_strong_staff_password()
    )
    was_locked = user.locked_until is not None or user.failed_login_attempts > 0
    user.password_hash = hash_password(issued_password)
    user.failed_login_attempts = 0
    user.locked_until = None

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="USER_PASSWORD_RESET",
        target_table="users",
        target_id=user.id,
        payload_json={
            "email": user.email,
            "role": user.role,
            "unlocked_brute_force": was_locked,
            "reason": payload.reason,
        },
    )
    await db.commit()
    return AdminResetUserPasswordOut(
        user_id=user.id,
        email=user.email,
        issued_password=issued_password,
        unlocked_account=was_locked,
    )
