"""Kiểm thử tích hợp luồng Admin cấp & kiểm soát tài khoản Quán đối tác + Vendor KDS Feed."""

from __future__ import annotations

import uuid
from pathlib import Path

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.rbac import UserRole
from app.core.redis import redis_manager
from app.core.security import create_access_token
from app.main import create_app


@pytest.fixture
def vendor_acct_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "vendor_accounts_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "vendor-acct-test-secret-key-min-32-chars!!")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "300")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def vendor_acct_app(vendor_acct_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(vendor_acct_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(vendor_acct_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=vendor_acct_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def _admin_headers(settings: Settings) -> dict[str, str]:
    token, _ = create_access_token(
        subject=uuid.uuid4(),
        role=UserRole.ADMIN.value,
        email="admin@lhu-minimart.id.vn",
        settings=settings,
    )
    return {"Authorization": f"Bearer {token}"}


async def test_admin_provision_lock_unlock_reset_and_vendor_kds_feed(
    client: AsyncClient, vendor_acct_settings: Settings
) -> None:
    admin_hdrs = _admin_headers(vendor_acct_settings)

    # 1. Seed 9 cơ sở LHU trước
    await client.post("/api/v1/campuses/seed-default", headers=admin_hdrs)
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")

    # 2. Admin cấp quán + tài khoản đăng nhập 1 bước (tự sinh mật khẩu mạnh)
    prov_res = await client.post(
        "/api/v1/vendors/admin/provision",
        headers=admin_hdrs,
        json={
            "owner_full_name": "Cô Lan — Cơm Tấm Cô A",
            "owner_email": "comtamcoa@lhu-partner.vn",
            "owner_phone": "0908123456",
            "name": "Cơm Tấm Cô A — Hẻm Cơ sở 3",
            "short_name": "Cơm Cô A",
            "vendor_type": "PARTNER",
            "campus_ids": [cs3_id],
            "total_portions_per_slot": 60,
            "current_commission_rate": 0.05,
        },
    )
    assert prov_res.status_code == 201
    prov_data = prov_res.json()["data"]
    vendor_id = prov_data["vendor"]["id"]
    issued_password = prov_data["issued_password"]
    assert len(issued_password) >= 12
    assert prov_data["account"]["email"] == "comtamcoa@lhu-partner.vn"
    assert prov_data["account"]["is_active"] is True

    # Trùng email phải báo 409
    dup_res = await client.post(
        "/api/v1/vendors/admin/provision",
        headers=admin_hdrs,
        json={
            "owner_full_name": "Quán Trùng",
            "owner_email": "COMTAMCOA@lhu-partner.vn",
            "name": "Quán Trùng Email",
            "short_name": "Trùng",
            "campus_ids": [cs3_id],
        },
    )
    assert dup_res.status_code == 409

    # 3. Chủ quán đăng nhập bằng tài khoản Admin vừa cấp
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "comtamcoa@lhu-partner.vn", "password": issued_password},
    )
    assert login_res.status_code == 200
    vendor_token = login_res.json()["data"]["access_token"]
    vendor_hdrs = {"Authorization": f"Bearer {vendor_token}"}

    # Chủ quán tự lấy thông tin quán & đơn bếp (ban đầu rỗng)
    me_res = await client.get("/api/v1/vendors/me", headers=vendor_hdrs)
    assert me_res.status_code == 200
    assert me_res.json()["data"]["id"] == vendor_id

    feed_res = await client.get("/api/v1/orders/vendor-orders/mine", headers=vendor_hdrs)
    assert feed_res.status_code == 200
    assert feed_res.json()["data"] == []

    # Chủ quán KHÔNG được gọi API admin accounts
    forbidden_res = await client.get("/api/v1/vendors/admin/accounts", headers=vendor_hdrs)
    assert forbidden_res.status_code == 403

    # 4. Admin xem danh sách quản trị tài khoản quán
    list_res = await client.get("/api/v1/vendors/admin/accounts", headers=admin_hdrs)
    assert list_res.status_code == 200
    accounts = list_res.json()["data"]
    assert len(accounts) == 1
    assert accounts[0]["vendor"]["id"] == vendor_id
    assert accounts[0]["account"]["is_active"] is True

    # 5. Admin khóa tài khoản quán -> tự tạm ngưng quán & chặn ngay cả JWT đang sống
    lock_res = await client.patch(
        f"/api/v1/vendors/{vendor_id}/account-status",
        headers=admin_hdrs,
        json={"is_active": False, "pause_vendor_when_locking": True, "reason": "Tạm nghỉ Tết"},
    )
    assert lock_res.status_code == 200
    assert lock_res.json()["data"]["account"]["is_active"] is False
    assert lock_res.json()["data"]["vendor"]["vendor_status"] == "PAUSED"

    # Đăng nhập bị từ chối
    locked_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "comtamcoa@lhu-partner.vn", "password": issued_password},
    )
    assert locked_login.status_code == 401
    assert locked_login.json()["code"] == "ACCOUNT_DISABLED"

    # JWT cũ cũng bị chặn thao tác ngay lập tức
    blocked_me = await client.get("/api/v1/vendors/me", headers=vendor_hdrs)
    assert blocked_me.status_code == 401
    assert blocked_me.json()["code"] == "ACCOUNT_DISABLED"

    # 6. Admin mở khóa lại & đặt lại mật khẩu
    unlock_res = await client.patch(
        f"/api/v1/vendors/{vendor_id}/account-status",
        headers=admin_hdrs,
        json={"is_active": True, "reason": "Mở lại bình thường"},
    )
    assert unlock_res.status_code == 200
    assert unlock_res.json()["data"]["account"]["is_active"] is True

    reset_res = await client.post(
        f"/api/v1/vendors/{vendor_id}/reset-password",
        headers=admin_hdrs,
        json={"reason": "Quán quên mật khẩu"},
    )
    assert reset_res.status_code == 200
    new_password = reset_res.json()["data"]["issued_password"]
    assert new_password != issued_password

    # Mật khẩu cũ thất bại, mật khẩu mới thành công
    old_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "comtamcoa@lhu-partner.vn", "password": issued_password},
    )
    assert old_login.status_code == 401

    new_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "comtamcoa@lhu-partner.vn", "password": new_password},
    )
    assert new_login.status_code == 200


async def test_ensure_default_campuses_and_provision_validation(
    client: AsyncClient, vendor_acct_settings: Settings
) -> None:
    from app.modules.campuses.service import ensure_default_campuses

    admin_hdrs = _admin_headers(vendor_acct_settings)

    # 1. ensure_default_campuses chạy idempotent (lần 1 tạo 9, lần 2 tạo 0)
    first = await ensure_default_campuses(vendor_acct_settings)
    assert first.campuses_created == 9
    assert first.total_campuses == 9

    second = await ensure_default_campuses(vendor_acct_settings)
    assert second.campuses_created == 0
    assert second.total_campuses == 9

    # 2. Danh sách vendors & admin/accounts có header chống cache HTTP
    v_res = await client.get("/api/v1/vendors")
    assert v_res.status_code == 200
    assert "no-store" in v_res.headers.get("cache-control", "")

    a_res = await client.get("/api/v1/vendors/admin/accounts", headers=admin_hdrs)
    assert a_res.status_code == 200
    assert "no-store" in a_res.headers.get("cache-control", "")

    # 3. Provision không chọn cơ sở nào -> 422
    empty_campus_res = await client.post(
        "/api/v1/vendors/admin/provision",
        headers=admin_hdrs,
        json={
            "owner_full_name": "Quán Không Cơ Sở",
            "owner_email": "nocampus@lhu-partner.vn",
            "name": "Quán Không Cơ Sở",
            "short_name": "NoCS",
            "campus_ids": [],
        },
    )
    assert empty_campus_res.status_code == 422
