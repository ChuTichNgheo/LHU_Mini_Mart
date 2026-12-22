"""Khởi tạo idempotent đúng 1 tài khoản Super Admin từ biến môi trường (Argon2id)."""

from __future__ import annotations

import re
from typing import TypedDict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.config import Settings, get_settings
from app.core.database import db_manager
from app.core.rbac import UserRole
from app.core.security import hash_password, validate_strong_password, verify_password
from app.modules.auth.models import LhuVerifiedStatus, User

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class SeedAdminResult(TypedDict):
    status: str
    email: str | None
    user_id: str | None
    reason: str | None


async def _upsert_admin_in_session(
    session: AsyncSession,
    *,
    admin_email: str,
    admin_password: str,
    admin_full_name: str,
) -> SeedAdminResult:
    by_email = (
        await session.execute(select(User).where(User.email == admin_email))
    ).scalar_one_or_none()

    existing_admins = list(
        (await session.execute(select(User).where(User.role == UserRole.ADMIN.value)))
        .scalars()
        .all()
    )

    # Nếu không tìm thấy theo email nhưng đã có đúng 1 tài khoản ADMIN cũ, cập nhật lại
    # chính tài khoản đó để đảm bảo luôn duy nhất 1 Super Admin & giữ nguyên khóa liên kết.
    target: User | None = by_email
    if target is None and len(existing_admins) == 1:
        target = existing_admins[0]
    elif target is None and len(existing_admins) > 1:
        raise ValueError(
            "Phát hiện nhiều hơn 1 tài khoản ADMIN hiện có trong DB; "
            "vui lòng kiểm tra bảng users trước khi đổi ADMIN_EMAIL."
        )

    if target is None:
        new_admin = User(
            email=admin_email,
            password_hash=hash_password(admin_password),
            full_name=admin_full_name,
            role=UserRole.ADMIN.value,
            lhu_verified_status=LhuVerifiedStatus.VERIFIED.value,
            is_active=True,
            failed_login_attempts=0,
            locked_until=None,
        )
        session.add(new_admin)
        await session.flush()
        await record_audit_log(
            session,
            actor_id=new_admin.id,
            actor_role=UserRole.ADMIN.value,
            action="ADMIN_ACCOUNT_SEEDED",
            target_table="users",
            target_id=new_admin.id,
            payload_json={"email": new_admin.email, "source": "env_seed"},
        )
        await session.commit()
        return {
            "status": "created",
            "email": new_admin.email,
            "user_id": str(new_admin.id),
            "reason": None,
        }

    changed = False
    password_updated = False
    previous_email = target.email

    if target.email != admin_email:
        target.email = admin_email
        changed = True
    if target.full_name != admin_full_name:
        target.full_name = admin_full_name
        changed = True
    if target.role != UserRole.ADMIN.value:
        target.role = UserRole.ADMIN.value
        changed = True
    if not target.is_active:
        target.is_active = True
        changed = True
    if target.lhu_verified_status != LhuVerifiedStatus.VERIFIED.value:
        target.lhu_verified_status = LhuVerifiedStatus.VERIFIED.value
        changed = True
    if target.failed_login_attempts != 0 or target.locked_until is not None:
        target.failed_login_attempts = 0
        target.locked_until = None
        changed = True

    if not target.password_hash or not verify_password(admin_password, target.password_hash):
        target.password_hash = hash_password(admin_password)
        password_updated = True
        changed = True

    if not changed:
        return {
            "status": "unchanged",
            "email": target.email,
            "user_id": str(target.id),
            "reason": None,
        }

    await record_audit_log(
        session,
        actor_id=target.id,
        actor_role=UserRole.ADMIN.value,
        action="ADMIN_ACCOUNT_UPDATED",
        target_table="users",
        target_id=target.id,
        payload_json={
            "previous_email": previous_email,
            "email": target.email,
            "password_updated": password_updated,
            "source": "env_seed",
        },
    )
    await session.commit()
    return {
        "status": "updated",
        "email": target.email,
        "user_id": str(target.id),
        "reason": None,
    }


async def ensure_admin_account(
    settings: Settings | None = None,
    *,
    session: AsyncSession | None = None,
) -> SeedAdminResult:
    """Đảm bảo tồn tại đúng 1 tài khoản ADMIN theo biến môi trường (idempotent)."""
    cfg = settings or get_settings()
    raw_email = cfg.ADMIN_EMAIL.strip().lower()
    raw_password = cfg.ADMIN_PASSWORD
    full_name = cfg.ADMIN_FULL_NAME.strip()[:120] or "Super Admin LHU Mini Mart"

    if not raw_email or not raw_password.strip():
        return {
            "status": "skipped",
            "email": None,
            "user_id": None,
            "reason": "ADMIN_EMAIL hoặc ADMIN_PASSWORD chưa được cấu hình",
        }

    if not _EMAIL_RE.match(raw_email) or len(raw_email) > 254:
        raise ValueError("ADMIN_EMAIL không đúng định dạng email hợp lệ")

    # Đảm bảo mật khẩu Admin đạt chuẩn bảo mật trước khi ghi DB (không in giá trị mật khẩu)
    validate_strong_password(raw_password)

    if session is not None:
        return await _upsert_admin_in_session(
            session,
            admin_email=raw_email,
            admin_password=raw_password,
            admin_full_name=full_name,
        )

    async with db_manager.session_factory() as db:
        return await _upsert_admin_in_session(
            db,
            admin_email=raw_email,
            admin_password=raw_password,
            admin_full_name=full_name,
        )
