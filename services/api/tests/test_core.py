"""Bộ kiểm thử độc lập cho Task T03 (FastAPI Core, DB, Redis, RBAC, Rate-Limit, Audit)."""

from __future__ import annotations

import uuid
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi import Depends, FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.audit import AuditLog, record_audit_log
from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.errors import ApiResponse, BadRequestError, UnauthorizedError
from app.core.rate_limit import rate_limit_dependency
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.core.redis import redis_manager
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    validate_strong_password,
    verify_password,
)
from app.main import create_app


@pytest.fixture
def test_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "t03_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "test-only-secret-key-with-at-least-32-chars!!")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "5")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def test_app(test_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(test_settings)

    @app.get("/_test/admin-only")
    async def admin_only(
        user: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    ) -> ApiResponse[dict[str, str]]:
        return ApiResponse(data={"user_id": str(user.id), "role": user.role.value})

    @app.post(
        "/_test/strict-limit",
        dependencies=[Depends(rate_limit_dependency(limit=2, window_seconds=60, scope="auth"))],
    )
    async def strict_limit() -> ApiResponse[dict[str, bool]]:
        return ApiResponse(data={"ok": True})

    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(test_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=test_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


async def test_health_endpoint_and_security_headers(client: AsyncClient) -> None:
    response = await client.get("/health", headers={"X-Request-ID": "req-t03-check"})
    assert response.status_code == 200

    body = response.json()
    assert body["success"] is True
    assert body["request_id"] == "req-t03-check"
    assert body["data"]["status"] == "ok"
    assert body["data"]["app_mode"] == "SANDBOX"
    assert body["data"]["checks"]["database"] == "ok"
    assert body["data"]["checks"]["redis"] in ("ok", "in_memory_fallback")

    assert response.headers["X-Request-ID"] == "req-t03-check"
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert "Referrer-Policy" in response.headers


def test_strong_password_policy_and_argon2id() -> None:
    with pytest.raises(BadRequestError) as exc_info:
        validate_strong_password("weakpass")
    assert exc_info.value.code == "WEAK_PASSWORD"

    strong = "LhuMart@2026!"
    hashed = hash_password(strong)
    assert hashed.startswith("$argon2id$")
    assert verify_password(strong, hashed) is True
    assert verify_password("WrongPass@2026!", hashed) is False


def test_jwt_create_decode_and_expiration(test_settings: Settings) -> None:
    uid = uuid.uuid4()
    token, expires_in = create_access_token(
        subject=uid,
        role=UserRole.VENDOR.value,
        email="quan@lhu.edu.vn",
        settings=test_settings,
    )
    assert expires_in > 0
    payload = decode_access_token(token, settings=test_settings)
    assert payload["sub"] == str(uid)
    assert payload["role"] == "VENDOR"
    assert payload["email"] == "quan@lhu.edu.vn"

    expired_token, _ = create_access_token(
        subject=uid,
        role=UserRole.CUSTOMER.value,
        expires_delta=timedelta(seconds=-5),
        settings=test_settings,
    )
    with pytest.raises(UnauthorizedError) as exc_info:
        decode_access_token(expired_token, settings=test_settings)
    assert exc_info.value.code == "TOKEN_EXPIRED"


async def test_rbac_enforcement_401_403_200(client: AsyncClient, test_settings: Settings) -> None:
    # 1. Thiếu token -> 401
    res_unauth = await client.get("/_test/admin-only")
    assert res_unauth.status_code == 401
    assert res_unauth.json()["code"] == "MISSING_TOKEN"

    # 2. Vai trò CUSTOMER -> 403
    customer_token, _ = create_access_token(
        subject=uuid.uuid4(),
        role=UserRole.CUSTOMER.value,
        settings=test_settings,
    )
    res_forbidden = await client.get(
        "/_test/admin-only",
        headers={"Authorization": f"Bearer {customer_token}"},
    )
    assert res_forbidden.status_code == 403
    assert res_forbidden.json()["code"] == "INSUFFICIENT_ROLE"

    # 3. Vai trò ADMIN -> 200
    admin_id = uuid.uuid4()
    admin_token, _ = create_access_token(
        subject=admin_id,
        role=UserRole.ADMIN.value,
        settings=test_settings,
    )
    res_ok = await client.get(
        "/_test/admin-only",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["data"]["user_id"] == str(admin_id)
    assert res_ok.json()["data"]["role"] == "ADMIN"


async def test_rate_limit_dependency_blocks_brute_force(client: AsyncClient) -> None:
    r1 = await client.post("/_test/strict-limit")
    r2 = await client.post("/_test/strict-limit")
    r3 = await client.post("/_test/strict-limit")

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
    assert r3.json()["code"] == "RATE_LIMITED"
    assert int(r3.headers["Retry-After"]) >= 1


async def test_audit_log_persistence(test_app: FastAPI) -> None:
    actor = uuid.uuid4()
    async with db_manager.session_factory() as session:
        await record_audit_log(
            session,
            actor_id=actor,
            actor_role=UserRole.ADMIN.value,
            action="ALLOCATION_UPDATED",
            target_table="allocation_snapshots",
            target_id="slot-lunch-2026-12-09",
            payload_json={"basket_capacity_units": 30},
        )
        await session.commit()

        result = await session.execute(select(AuditLog).where(AuditLog.actor_id == actor))
        saved = result.scalar_one()
        assert saved.action == "ALLOCATION_UPDATED"
        assert saved.payload_json == {"basket_capacity_units": 30}


def test_production_rejects_default_jwt_secret() -> None:
    with pytest.raises(ValueError, match="JWT_SECRET"):
        Settings(APP_ENV="production", _env_file=None)
