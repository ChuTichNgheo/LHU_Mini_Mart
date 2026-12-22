"""Kiểm thử khởi tạo Super Admin idempotent, Login thật, khóa RBAC & tài khoản VENDOR/SHIPPER."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.rbac import UserRole
from app.core.redis import redis_manager
from app.main import create_app
from app.modules.auth.bootstrap import ensure_admin_account
from app.modules.auth.models import User

_TEST_ADMIN_EMAIL = "superadmin.test@lhu-minimart.id.vn"
_TEST_ADMIN_PASS_1 = "SuperAdm!n#2026StrongA"
_TEST_ADMIN_PASS_2 = "SuperAdm!n#2026StrongB"
_TEST_STAFF_PASS = "StaffPass#2026Secure!"


@pytest.fixture
def admin_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "admin_rbac_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "LIVE")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "admin-rbac-test-secret-key-min-32-characters!!")
    monkeypatch.setenv("ADMIN_EMAIL", _TEST_ADMIN_EMAIL)
    monkeypatch.setenv("ADMIN_PASSWORD", _TEST_ADMIN_PASS_1)
    monkeypatch.setenv("ADMIN_FULL_NAME", "Quản trị trưởng LHU")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "500")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def admin_app(admin_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(admin_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(admin_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=admin_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


async def test_seed_admin_idempotent_and_argon2id(
    admin_app: FastAPI, admin_settings: Settings
) -> None:
    _ = admin_app
    # 1. Tạo mới lần đầu
    res1 = await ensure_admin_account(admin_settings)
    assert res1["status"] == "created"
    assert res1["email"] == _TEST_ADMIN_EMAIL

    # Kiểm tra trong DB chỉ có 1 ADMIN và mật khẩu băm Argon2id (không lưu plaintext)
    async with db_manager.session_factory() as session:
        admins = list(
            (await session.execute(select(User).where(User.role == UserRole.ADMIN.value)))
            .scalars()
            .all()
        )
        assert len(admins) == 1
        assert admins[0].password_hash is not None
        assert admins[0].password_hash.startswith("$argon2id$")
        assert _TEST_ADMIN_PASS_1 not in admins[0].password_hash

    # 2. Chạy lại cùng thông số -> unchanged (idempotent)
    res2 = await ensure_admin_account(admin_settings)
    assert res2["status"] == "unchanged"
    assert res2["user_id"] == res1["user_id"]

    # 3. Đổi email & mật khẩu trong Settings -> vẫn giữ đúng 1 ADMIN, cập nhật tại chỗ
    updated_cfg = admin_settings.model_copy(
        update={
            "ADMIN_EMAIL": "rotated.admin@lhu-minimart.id.vn",
            "ADMIN_PASSWORD": _TEST_ADMIN_PASS_2,
        }
    )
    res3 = await ensure_admin_account(updated_cfg)
    assert res3["status"] == "updated"
    assert res3["user_id"] == res1["user_id"]
    assert res3["email"] == "rotated.admin@lhu-minimart.id.vn"

    async with db_manager.session_factory() as session:
        admins = list(
            (await session.execute(select(User).where(User.role == UserRole.ADMIN.value)))
            .scalars()
            .all()
        )
        assert len(admins) == 1
        assert admins[0].email == "rotated.admin@lhu-minimart.id.vn"


async def test_admin_login_wrong_password_missing_jwt_and_staff_lifecycle(
    client: AsyncClient, admin_settings: Settings
) -> None:
    # Khởi tạo Admin thật trong DB
    seed_res = await ensure_admin_account(admin_settings)
    assert seed_res["status"] == "created"
    admin_id = seed_res["user_id"]

    # 1. Không JWT -> bị 401 trên mọi endpoint bảo vệ
    for url in (
        "/api/v1/auth/me",
        "/api/v1/auth/admin/users",
        "/api/v1/vendors/admin/accounts",
        "/api/v1/allocation/shippers",
    ):
        no_auth = await client.get(url)
        assert no_auth.status_code == 401, f"Expected 401 for {url}, got {no_auth.status_code}"
        assert no_auth.json()["code"] == "MISSING_TOKEN"

    # 2. Sai mật khẩu Admin -> bị 401 INVALID_CREDENTIALS
    wrong = await client.post(
        "/api/v1/auth/login",
        json={"email": _TEST_ADMIN_EMAIL, "password": "WrongAdminPassword@99"},
    )
    assert wrong.status_code == 401
    assert wrong.json()["code"] == "INVALID_CREDENTIALS"

    # 3. Đăng nhập đúng Admin thật -> 200 + JWT role ADMIN
    login_ok = await client.post(
        "/api/v1/auth/login",
        json={"email": _TEST_ADMIN_EMAIL, "password": _TEST_ADMIN_PASS_1},
    )
    assert login_ok.status_code == 200
    admin_data = login_ok.json()["data"]
    assert admin_data["user"]["role"] == "ADMIN"
    assert admin_data["user"]["email"] == _TEST_ADMIN_EMAIL
    admin_hdrs = {"Authorization": f"Bearer {admin_data['access_token']}"}

    # 4. Admin không thể tự khóa chính mình
    lock_self = await client.patch(
        f"/api/v1/auth/admin/users/{admin_id}/status",
        headers=admin_hdrs,
        json={"is_active": False},
    )
    assert lock_self.status_code == 403

    # 5. Không thể tạo thêm ADMIN qua endpoint tạo nhân sự
    create_admin_blocked = await client.post(
        "/api/v1/auth/admin/users",
        headers=admin_hdrs,
        json={
            "email": "rogue@lhu-minimart.id.vn",
            "full_name": "Rogue Admin",
            "role": "ADMIN",
            "password": _TEST_STAFF_PASS,
        },
    )
    assert create_admin_blocked.status_code == 422

    # 6. Admin tạo tài khoản SHIPPER & VENDOR thật
    shipper_res = await client.post(
        "/api/v1/auth/admin/users",
        headers=admin_hdrs,
        json={
            "email": "shipper.real@lhu.edu.vn",
            "full_name": "Shipper Ca Trưa",
            "phone": "0909112233",
            "role": "SHIPPER",
            "password": _TEST_STAFF_PASS,
        },
    )
    assert shipper_res.status_code == 201
    shipper_id = shipper_res.json()["data"]["account"]["id"]
    assert shipper_res.json()["data"]["account"]["role"] == "SHIPPER"

    vendor_user_res = await client.post(
        "/api/v1/auth/admin/users",
        headers=admin_hdrs,
        json={
            "email": "vendor.real@lhu-partner.vn",
            "full_name": "Chủ Quán Thực Tế",
            "role": "VENDOR",
        },
    )
    assert vendor_user_res.status_code == 201
    vendor_issued_pwd = vendor_user_res.json()["data"]["issued_password"]
    assert len(vendor_issued_pwd) >= 12

    # 7. Shipper đăng nhập thật & bị chặn 403 trên API Admin
    sh_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "shipper.real@lhu.edu.vn", "password": _TEST_STAFF_PASS},
    )
    assert sh_login.status_code == 200
    sh_token = sh_login.json()["data"]["access_token"]
    sh_hdrs = {"Authorization": f"Bearer {sh_token}"}

    sh_forbidden = await client.get("/api/v1/auth/admin/users", headers=sh_hdrs)
    assert sh_forbidden.status_code == 403
    assert sh_forbidden.json()["code"] == "INSUFFICIENT_ROLE"

    # 8. Admin đổi mật khẩu Shipper -> cũ 401, mới 200
    reset_res = await client.post(
        f"/api/v1/auth/admin/users/{shipper_id}/reset-password",
        headers=admin_hdrs,
        json={"reason": "Đổi mật khẩu định kỳ"},
    )
    assert reset_res.status_code == 200
    new_sh_pwd = reset_res.json()["data"]["issued_password"]
    assert new_sh_pwd != _TEST_STAFF_PASS

    old_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "shipper.real@lhu.edu.vn", "password": _TEST_STAFF_PASS},
    )
    assert old_login.status_code == 401

    new_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "shipper.real@lhu.edu.vn", "password": new_sh_pwd},
    )
    assert new_login.status_code == 200
    new_sh_hdrs = {"Authorization": f"Bearer {new_login.json()['data']['access_token']}"}

    # 9. Admin khóa tài khoản Shipper -> login bị 401 & /auth/me bị 401 ACCOUNT_DISABLED
    lock_res = await client.patch(
        f"/api/v1/auth/admin/users/{shipper_id}/status",
        headers=admin_hdrs,
        json={"is_active": False, "reason": "Tạm nghỉ"},
    )
    assert lock_res.status_code == 200
    assert lock_res.json()["data"]["is_active"] is False

    locked_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "shipper.real@lhu.edu.vn", "password": new_sh_pwd},
    )
    assert locked_login.status_code == 401
    assert locked_login.json()["code"] == "ACCOUNT_DISABLED"

    locked_me = await client.get("/api/v1/auth/me", headers=new_sh_hdrs)
    assert locked_me.status_code == 401
    assert locked_me.json()["code"] == "ACCOUNT_DISABLED"

    # 10. Mở khóa lại -> đăng nhập 200
    unlock_res = await client.patch(
        f"/api/v1/auth/admin/users/{shipper_id}/status",
        headers=admin_hdrs,
        json={"is_active": True, "reason": "Hoạt động lại"},
    )
    assert unlock_res.status_code == 200
    relogin = await client.post(
        "/api/v1/auth/login",
        json={"email": "shipper.real@lhu.edu.vn", "password": new_sh_pwd},
    )
    assert relogin.status_code == 200


async def test_seed_admin_skipped_when_env_empty(admin_settings: Settings) -> None:
    empty_cfg = admin_settings.model_copy(update={"ADMIN_EMAIL": "", "ADMIN_PASSWORD": ""})
    res = await ensure_admin_account(empty_cfg)
    assert res["status"] == "skipped"
