"""Bảo mật cốt lõi: chính sách mật khẩu mạnh, Argon2id hash, JWT & Captcha chống brute-force."""

from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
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

# Danh sách mật khẩu yếu phổ biến dù đủ 4 nhóm ký tự (chống credential stuffing)
_COMMON_WEAK_PASSWORDS = frozenset(
    {
        "password1!",
        "password@123",
        "p@ssw0rd",
        "p@ssword1",
        "admin@123",
        "admin123!",
        "qwerty@123",
        "abc@1234",
        "welcome@123",
        "12345678a@",
        "lhu@1234",
        "lhu@12345",
        "lhuminimart@123",
    }
)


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
    if password.strip().lower() in _COMMON_WEAK_PASSWORDS:
        errors.append("Mật khẩu này quá phổ biến và dễ đoán, vui lòng chọn mật khẩu khác")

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


@dataclass(frozen=True, slots=True)
class CaptchaChallenge:
    """Thử thách Captcha tự lưu trữ (stateless HMAC-SHA256) không phụ thuộc bên thứ ba."""

    provider: str
    question: str
    challenge_token: str
    expires_in_seconds: int


def _sign_captcha_payload(raw_payload: str, secret: str) -> str:
    mac = hmac.new(
        key=f"lhu-captcha:{secret}".encode(),
        msg=raw_payload.encode(),
        digestmod=hashlib.sha256,
    ).digest()
    return base64.urlsafe_b64encode(mac).decode().rstrip("=")


def create_self_hosted_captcha_challenge(settings: Settings | None = None) -> CaptchaChallenge:
    """Tạo thử thách phép tính cộng/trừ đơn giản kèm chữ ký HMAC có hạn dùng ngắn."""
    cfg = settings or get_settings()
    a = secrets.randbelow(18) + 2  # 2..19
    b = secrets.randbelow(9) + 1  # 1..9
    answer = a + b
    nonce = secrets.token_urlsafe(8)
    ttl = timedelta(seconds=cfg.CAPTCHA_CHALLENGE_TTL_SECONDS)
    exp = int((datetime.now(UTC) + ttl).timestamp())
    raw_payload = f"{nonce}.{exp}.{answer}"
    encoded_payload = base64.urlsafe_b64encode(raw_payload.encode()).decode().rstrip("=")
    signature = _sign_captcha_payload(encoded_payload, cfg.JWT_SECRET)
    return CaptchaChallenge(
        provider="self_hosted",
        question=f"{a} + {b} = ?",
        challenge_token=f"{encoded_payload}.{signature}",
        expires_in_seconds=cfg.CAPTCHA_CHALLENGE_TTL_SECONDS,
    )


def verify_self_hosted_captcha_token(token: str, settings: Settings | None = None) -> bool:
    """Xác thực chuỗi `<challenge_token>:<answer>` theo chữ ký HMAC và thời hạn."""
    cfg = settings or get_settings()
    if ":" not in token:
        return False
    challenge_part, answer_part = token.rsplit(":", 1)
    answer_clean = answer_part.strip()
    if not answer_clean or "." not in challenge_part:
        return False

    encoded_payload, provided_sig = challenge_part.split(".", 1)
    expected_sig = _sign_captcha_payload(encoded_payload, cfg.JWT_SECRET)
    if not hmac.compare_digest(provided_sig, expected_sig):
        return False

    try:
        padding = "=" * (-len(encoded_payload) % 4)
        raw_payload = base64.urlsafe_b64decode(encoded_payload + padding).decode()
        _nonce, exp_str, expected_answer = raw_payload.split(".", 2)
        exp_ts = int(exp_str)
    except (ValueError, UnicodeDecodeError):
        return False

    now_ts = int(datetime.now(UTC).timestamp())
    if now_ts > exp_ts:
        return False

    return hmac.compare_digest(answer_clean, expected_answer)


async def verify_turnstile_captcha_token(
    token: str,
    *,
    remote_ip: str | None = None,
    settings: Settings | None = None,
) -> bool:
    """Xác thực Cloudflare Turnstile token qua API chính thức."""
    cfg = settings or get_settings()
    secret = cfg.TURNSTILE_SECRET_KEY.strip()
    if not secret or not token.strip():
        return False

    form_data: dict[str, str] = {"secret": secret, "response": token.strip()}
    if remote_ip:
        form_data["remoteip"] = remote_ip

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                "https://challenges.cloudflare.com/turnstile/v0/siteverify",
                data=form_data,
            )
    except httpx.HTTPError:
        return False

    if resp.status_code != 200:
        return False
    body = resp.json()
    return bool(body.get("success"))


async def verify_captcha_token(
    token: str | None,
    *,
    remote_ip: str | None = None,
    settings: Settings | None = None,
) -> None:
    """Kiểm tra Captcha theo cấu hình provider; ném BadRequestError nếu thiếu hoặc sai."""
    cfg = settings or get_settings()
    provider = cfg.effective_captcha_provider
    if provider == "disabled":
        return

    if not token or not token.strip():
        raise BadRequestError(
            message="Vui lòng hoàn thành xác minh Captcha trước khi thử đăng nhập lại",
            code="CAPTCHA_REQUIRED",
            details={"provider": provider},
        )

    if provider == "turnstile":
        valid = await verify_turnstile_captcha_token(token, remote_ip=remote_ip, settings=cfg)
    else:
        valid = verify_self_hosted_captcha_token(token, settings=cfg)

    if not valid:
        raise BadRequestError(
            message="Mã xác minh Captcha không hợp lệ hoặc đã hết hạn",
            code="CAPTCHA_INVALID",
            details={"provider": provider},
        )
