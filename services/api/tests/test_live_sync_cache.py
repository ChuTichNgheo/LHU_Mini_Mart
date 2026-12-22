"""Kiểm thử đồng bộ dữ liệu live: Redis invalidation, Cache-Control: no-store, campuses & flags."""

from __future__ import annotations

import uuid
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.core.cache_sync import CAMPUSES_REDIS_KEY_PREFIX, NO_STORE_CACHE_CONTROL
from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.feature_flags import FEATURE_FLAGS_REDIS_KEY
from app.core.rbac import UserRole
from app.core.redis import redis_manager
from app.core.security import create_access_token
from app.main import create_app


@pytest.fixture
def sync_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "live_sync_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "live-sync-test-secret-key-min-32-characters-long!!")
    monkeypatch.setenv("SEPAY_WEBHOOK_SECRET", "sync-sepay-secret-123")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "500")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def sync_app(sync_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(sync_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(sync_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=sync_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def _admin_headers(settings: Settings) -> dict[str, str]:
    token, _ = create_access_token(
        subject=uuid.uuid4(),
        role=UserRole.ADMIN.value,
        email="admin-sync@lhu.edu.vn",
        settings=settings,
    )
    return {"Authorization": f"Bearer {token}"}


class _FakeRedisClient:
    """Fake Redis async đủ để kiểm chứng delete / scan_iter / rate-limit khi Admin đổi cấu hình."""

    def __init__(self) -> None:
        self.deleted_calls: list[tuple[str, ...]] = []

    async def delete(self, *keys: str) -> int:
        self.deleted_calls.append(keys)
        return len(keys)

    async def scan_iter(self, match: str = "*", count: int = 100):  # noqa: ARG002
        if match.startswith(CAMPUSES_REDIS_KEY_PREFIX):
            yield f"{CAMPUSES_REDIS_KEY_PREFIX}:list"
        return

    async def eval(self, _script: str, _numkeys: int, _key: str, ttl_ms: int) -> list[int]:
        return [1, int(ttl_ms)]

    async def get(self, _key: str) -> str | None:
        return None

    async def set(self, _key: str, _value: str, ex: int | None = None) -> bool:  # noqa: ARG002
        return True

    async def aclose(self) -> None:
        return None


async def test_no_store_headers_on_dynamic_endpoints(client: AsyncClient) -> None:
    """Các endpoint flags, campuses, products, categories, slots đều gắn Cache-Control: no-store."""
    for path in (
        "/api/v1/config/flags",
        "/api/v1/ops/public-flags",
        "/api/v1/campuses",
        "/api/v1/catalog/products",
        "/api/v1/catalog/categories",
        "/api/v1/allocation/slots",
        "/api/v1/allocation/stations",
        "/api/v1/inventory/slot-caps",
    ):
        res = await client.get(path)
        assert res.status_code == 200, f"Endpoint {path} failed with {res.status_code}"
        cache_control = res.headers.get("cache-control", "")
        assert "no-store" in cache_control, f"Missing no-store on {path}: {cache_control!r}"
        assert cache_control == NO_STORE_CACHE_CONTROL


async def test_admin_lock_campus_returns_locked_immediately_and_clears_cache(
    client: AsyncClient,
    sync_settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Admin khóa 1 cơ sở -> API GET /campuses trả LOCKED ngay lập tức và xóa cache Redis."""
    admin = _admin_headers(sync_settings)
    await client.post("/api/v1/campuses/seed-default", headers=admin)

    before_list = (await client.get("/api/v1/campuses")).json()["data"]
    cs3 = next(c for c in before_list if c["short_code"] == "3")
    assert cs3["status"] == "ACTIVE"

    fake_redis = _FakeRedisClient()
    monkeypatch.setattr(redis_manager, "_client", fake_redis)
    revalidate_mock = AsyncMock(return_value=True)
    monkeypatch.setattr("app.modules.campuses.service.trigger_customer_revalidate", revalidate_mock)

    patch_res = await client.patch(
        f"/api/v1/campuses/{cs3['id']}",
        headers=admin,
        json={"status": "LOCKED"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["status"] == "LOCKED"

    # Kiểm tra xóa Redis cache ngay lập tức & gọi revalidate
    deleted_flat = [k for call in fake_redis.deleted_calls for k in call]
    assert CAMPUSES_REDIS_KEY_PREFIX in deleted_flat
    assert f"{CAMPUSES_REDIS_KEY_PREFIX}:list" in deleted_flat
    revalidate_mock.assert_awaited_once()

    # Đọc lại ngay sau khi khóa -> phải là LOCKED và no-store
    after_res = await client.get("/api/v1/campuses")
    assert after_res.status_code == 200
    assert "no-store" in after_res.headers.get("cache-control", "")
    cs3_after = next(c for c in after_res.json()["data"] if c["id"] == cs3["id"])
    assert cs3_after["status"] == "LOCKED"


async def test_admin_enable_student_shop_syncs_flags_immediately_and_clears_cache(
    client: AsyncClient,
    sync_settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Admin bật enable_student_shop -> GET /config/flags trả true ngay lập tức và xóa Redis."""
    admin = _admin_headers(sync_settings)

    initial_res = await client.get("/api/v1/config/flags")
    assert initial_res.status_code == 200
    assert "no-store" in initial_res.headers.get("cache-control", "")
    assert initial_res.json()["data"]["enable_student_shop"] is False

    fake_redis = _FakeRedisClient()
    monkeypatch.setattr(redis_manager, "_client", fake_redis)
    revalidate_mock = AsyncMock(return_value=True)
    monkeypatch.setattr("app.core.feature_flags.trigger_customer_revalidate", revalidate_mock)

    put_res = await client.put(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_student_shop": True},
    )
    assert put_res.status_code == 200
    assert put_res.json()["data"]["enable_student_shop"] is True

    deleted_flat = [k for call in fake_redis.deleted_calls for k in call]
    assert FEATURE_FLAGS_REDIS_KEY in deleted_flat
    revalidate_mock.assert_awaited_once()

    # Đọc lại ngay lập tức qua GET /api/v1/config/flags -> True
    after_res = await client.get("/api/v1/config/flags")
    assert after_res.status_code == 200
    assert "no-store" in after_res.headers.get("cache-control", "")
    assert after_res.json()["data"]["enable_student_shop"] is True

    # Cập nhật qua PUT /api/v1/ops/settings/feature_flags cũng xóa cache ngay lập tức
    fake_redis.deleted_calls.clear()
    settings_res = await client.put(
        "/api/v1/ops/settings/feature_flags",
        headers=admin,
        json={
            "value_json": {**after_res.json()["data"], "enable_student_shop": False},
            "category": "FEATURE_FLAGS",
            "is_public": True,
        },
    )
    assert settings_res.status_code == 200
    deleted_after_setting = [k for call in fake_redis.deleted_calls for k in call]
    assert FEATURE_FLAGS_REDIS_KEY in deleted_after_setting

    final_res = await client.get("/api/v1/config/flags")
    assert final_res.status_code == 200
    assert final_res.json()["data"]["enable_student_shop"] is False
