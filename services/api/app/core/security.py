"""Bảo mật cốt lõi: chính sách mật khẩu mạnh, Argon2id hash & JWT access token."""

from __future__ import annotations

import re
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from pwdlib import PasswordHash

from app.core.config import Settings, get_settings
from app.core.errors import BadRequestError, UnauthorizedError

# Argon2id theo khuyến nghị OWASP (tự sinh salt ngẫu nhiên, chống GPU brute-force)
_password_hasher = PasswordHash.recommended()

_RE_UPPER = re.compile(r"[A-Z]")
_RE_LOWER = re.compile(r"[a-z]")
_RE_DIGIT = re.compile(r"\d")
_RE_SPECIAL = re.compile(r"[^A-Za-z0-9]")


def validate_strong_password(password: str) -> None:
    """Kiểm tra chính sách mật khẩu mạnh khớp StrongPasswordSchema (shared-types)."""
    errors: list[str] = []
    if len(password) < 8:
        errors.append("Mật khẩu phải có ít nhất 8 ký tự")
    if len(password) > 128:
        errors.append("Mật khẩu không vượt quá 128 ký tự")
    if not _RE_UPPER.search(password):
        errors.append("Mật khẩu phải có ít nhất 1 chữ in hoa")
    if not _RE_LOWER.search(password):
        errors.append("Mật khẩu phải có ít nhất 1 chữ thường")
    if not _RE_DIGIT.search(password):
        errors.append("Mật khẩu phải có ít nhất 1 chữ số")
    if not _RE_SPECIAL.search(password):
        errors.append("Mật khẩu phải có ít nhất 1 ký tự đặc biệt")

    if errors:
        raise BadRequestError(
            message=errors[0],
            code="WEAK_PASSWORD",
            details={"violations": errors},
        )


def hash_password(plain_password: str) -> str:
    """Băm mật khẩu bằng Argon2id (tự validate chính sách mật khẩu mạnh trước)."""
    validate_strong_password(plain_password)
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """So khớp mật khẩu thời gian hằng số chống timing attack."""
    if not plain_password or not password_hash:
        return False
    return _password_hasher.verify(plain_password, password_hash)


def create_access_token(
    *,
    subject: str | uuid.UUID,
    role: str,
    email: str | None = None,
    expires_delta: timedelta | None = None,
    settings: Settings | None = None,
) -> tuple[str, int]:
    """Tạo JWT access token kèm jti, iat, exp và role; trả về (token, expires_in_seconds)."""
    cfg = settings or get_settings()
    now = datetime.now(UTC)
    delta = expires_delta or timedelta(minutes=cfg.JWT_ACCESS_TOKEN_EXPIRE_MINUTES)
    expires_at = now + delta

    payload: dict[str, Any] = {
        "sub": str(subject),
        "role": role,
        "type": "access",
        "jti": uuid.uuid4().hex,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    if email is not None:
        payload["email"] = email

    token = jwt.encode(payload, cfg.JWT_SECRET, algorithm=cfg.JWT_ALGORITHM)
    return token, max(1, int(delta.total_seconds()))


def decode_access_token(token: str, settings: Settings | None = None) -> dict[str, Any]:
    """Giải mã và xác thực chữ ký/hạn dùng của JWT access token."""
    cfg = settings or get_settings()
    try:
        payload = jwt.decode(
            token,
            cfg.JWT_SECRET,
            algorithms=[cfg.JWT_ALGORITHM],
            options={"require": ["sub", "role", "exp", "iat", "type"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedError(
            message="Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại",
            code="TOKEN_EXPIRED",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise UnauthorizedError(
            message="Token xác thực không hợp lệ",
            code="INVALID_TOKEN",
        ) from exc

    if payload.get("type") != "access":
        raise UnauthorizedError(
            message="Loại token không hợp lệ",
            code="INVALID_TOKEN_TYPE",
        )

    return payload
