"""Bộ kiểm thử bảo mật, chống brute-force, Captcha & rà soát secret (Task T14 — TC 8)."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.errors import BadRequestError
from app.core.redis import redis_manager
from app.core.security import (
    create_self_hosted_captcha_challenge,
    validate_strong_password,
    verify_self_hosted_captcha_token,
)
from app.main import create_app


@pytest.fixture
def t14_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "t14_security.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "t14-security-secret-key-minimum-32-characters-long!")
    monkeypatch.setenv("CAPTCHA_PROVIDER", "self_hosted")
    monkeypatch.setenv("CAPTCHA_REQUIRED_AFTER_FAILURES", "3")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "200")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "50")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def t14_app(t14_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(t14_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(t14_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=t14_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def _solve_math_question(question: str) -> str:
    # Dạng "7 + 5 = ?"
    expr = question.split("=")[0].strip()
    left, right = expr.split("+")
    return str(int(left.strip()) + int(right.strip()))


def test_common_weak_passwords_rejected() -> None:
    for pwd in ("Password1!", "Admin@123", "Lhu@12345", "P@ssw0rd"):
        with pytest.raises(BadRequestError) as exc_info:
            validate_strong_password(pwd)
        assert exc_info.value.code == "WEAK_PASSWORD"

    # Mật khẩu mạnh thực sự phải hợp lệ
    validate_strong_password("LhuMiniMart#2026!Safe")


def test_self_hosted_captcha_hmac_integrity(t14_settings: Settings) -> None:
    challenge = create_self_hosted_captcha_challenge(t14_settings)
    answer = _solve_math_question(challenge.question)
    valid_token = f"{challenge.challenge_token}:{answer}"
    assert verify_self_hosted_captcha_token(valid_token, t14_settings) is True

    # Đáp án sai bị từ chối
    wrong_token = f"{challenge.challenge_token}:999"
    assert verify_self_hosted_captcha_token(wrong_token, t14_settings) is False

    # Giả mạo chữ ký bị từ chối
    tampered = f"{challenge.challenge_token[:-3]}abc:{answer}"
    assert verify_self_hosted_captcha_token(tampered, t14_settings) is False


def test_production_config_guards() -> None:
    # Cấm dùng JWT_SECRET mặc định trong production
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            APP_ENV="production",
            CORS_ORIGINS="https://lhuminimart.id.vn",
            CAPTCHA_PROVIDER="self_hosted",
        )

    # Cấm dùng CAPTCHA_PROVIDER=disabled trong production
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            APP_ENV="production",
            JWT_SECRET="prod-random-secret-key-with-at-least-32-chars!!",
            CORS_ORIGINS="https://lhuminimart.id.vn",
            CAPTCHA_PROVIDER="disabled",
        )

    # Cấm wildcard CORS trong production
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            APP_ENV="production",
            JWT_SECRET="prod-random-secret-key-with-at-least-32-chars!!",
            CORS_ORIGINS="*",
            CAPTCHA_PROVIDER="self_hosted",
        )


async def test_bruteforce_triggers_captcha_then_lockout(client: AsyncClient) -> None:
    # 1. Đăng ký tài khoản hợp lệ
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "baomat01@lhu.edu.vn",
            "password": "LhuSecurity#2026!Ok",
            "full_name": "Lê Bảo Mật",
        },
    )
    assert reg.status_code == 201

    # 2. Nhập sai 3 lần đầu -> 401 INVALID_CREDENTIALS
    for _ in range(3):
        res = await client.post(
            "/api/v1/auth/login",
            json={"email": "baomat01@lhu.edu.vn", "password": "WrongPassword#1!"},
        )
        assert res.status_code == 401
        assert res.json()["code"] == "INVALID_CREDENTIALS"

    # 3. Lần thứ 4 không gửi captcha_token -> 400 CAPTCHA_REQUIRED
    need_captcha = await client.post(
        "/api/v1/auth/login",
        json={"email": "baomat01@lhu.edu.vn", "password": "WrongPassword#1!"},
    )
    assert need_captcha.status_code == 400
    assert need_captcha.json()["code"] == "CAPTCHA_REQUIRED"

    # 4. Lấy thử thách Captcha từ API, gửi đáp án sai -> 400 CAPTCHA_INVALID
    ch_res = await client.get("/api/v1/auth/captcha/challenge")
    assert ch_res.status_code == 200
    challenge_data = ch_res.json()["data"]
    assert challenge_data["provider"] == "self_hosted"

    bad_captcha = await client.post(
        "/api/v1/auth/login",
        json={
            "email": "baomat01@lhu.edu.vn",
            "password": "WrongPassword#1!",
            "captcha_token": f"{challenge_data['challenge_token']}:9999",
        },
    )
    assert bad_captcha.status_code == 400
    assert bad_captcha.json()["code"] == "CAPTCHA_INVALID"

    # 5. Giải đúng Captcha nhưng vẫn nhập sai mật khẩu thêm 2 lần (tổng 5 lần) -> khóa 429
    for _ in range(2):
        ch = (await client.get("/api/v1/auth/captcha/challenge")).json()["data"]
        ans = _solve_math_question(ch["question"])
        res = await client.post(
            "/api/v1/auth/login",
            json={
                "email": "baomat01@lhu.edu.vn",
                "password": "WrongPassword#1!",
                "captcha_token": f"{ch['challenge_token']}:{ans}",
            },
        )
        assert res.status_code == 401

    # 6. Lần tiếp theo dù đúng mật khẩu vẫn bị khóa 429 ACCOUNT_LOCKED kèm Retry-After
    locked = await client.post(
        "/api/v1/auth/login",
        json={"email": "baomat01@lhu.edu.vn", "password": "LhuSecurity#2026!Ok"},
    )
    assert locked.status_code == 429
    assert locked.json()["code"] == "ACCOUNT_LOCKED"
    assert "retry-after" in {k.lower() for k in locked.headers}


async def test_security_headers_present_on_api_responses(client: AsyncClient) -> None:
    res = await client.get("/health")
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "x-request-id" in {k.lower() for k in res.headers}


def test_git_secret_hygiene_audit_clean() -> None:
    repo_root = Path(__file__).resolve().parents[3]
    script_path = repo_root / "scripts" / "backup" / "audit_secrets.py"
    spec = importlib.util.spec_from_file_location("audit_secrets", script_path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    findings = module.audit_repository(repo_root)
    assert findings == [], f"Phát hiện secret/file cấm trên Git: {findings}"
