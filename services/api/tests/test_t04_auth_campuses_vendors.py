"""Bộ kiểm thử tích hợp cho Task T04 (Auth, Campuses 9 điểm LHU & Vendors)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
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
from app.modules.auth import service as auth_service


@pytest.fixture
def t04_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "t04_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "t04-test-secret-key-with-minimum-32-characters!!")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-google-client-id.apps.googleusercontent.com")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "200")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "50")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def t04_app(t04_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(t04_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(t04_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=t04_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def _make_admin_headers(settings: Settings) -> dict[str, str]:
    token, _ = create_access_token(
        subject=uuid.uuid4(),
        role=UserRole.ADMIN.value,
        email="admin@lhu.edu.vn",
        settings=settings,
    )
    return {"Authorization": f"Bearer {token}"}


async def test_auth_register_login_bruteforce_lockout_and_verify(
    client: AsyncClient, t04_settings: Settings
) -> None:
    # 1. Đăng ký mật khẩu yếu bị chặn
    weak_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "sv01@lhu.edu.vn",
            "password": "weakpassword",
            "full_name": "Nguyễn Văn An",
        },
    )
    assert weak_res.status_code == 400
    assert weak_res.json()["code"] == "WEAK_PASSWORD"

    # 2. Đăng ký hợp lệ
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "SV01@lhu.edu.vn",
            "password": "LhuStudent@2026!",
            "full_name": "Nguyễn Văn An",
            "member_code": "122001234",
            "phone": "0901234567",
        },
    )
    assert reg_res.status_code == 201
    reg_data = reg_res.json()["data"]
    user_id = reg_data["user"]["id"]
    token = reg_data["access_token"]
    assert reg_data["user"]["email"] == "sv01@lhu.edu.vn"
    assert reg_data["user"]["role"] == "CUSTOMER"
    assert reg_data["user"]["lhu_verified_status"] == "PENDING"

    # 3. Đọc /me & Admin duyệt xác minh thành viên LHU
    me_res = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["data"]["member_code"] == "122001234"

    verify_res = await client.patch(
        f"/api/v1/auth/users/{user_id}/verify",
        headers=_make_admin_headers(t04_settings),
        json={"lhu_verified_status": "VERIFIED", "note": "Đã đối chiếu thẻ SV"},
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["data"]["lhu_verified_status"] == "VERIFIED"

    # 4. Nhập sai mật khẩu 5 lần -> khóa tạm tài khoản (429 ACCOUNT_LOCKED)
    for _ in range(5):
        bad = await client.post(
            "/api/v1/auth/login",
            json={"email": "sv01@lhu.edu.vn", "password": "WrongPassword@1"},
        )
        assert bad.status_code == 401

    locked = await client.post(
        "/api/v1/auth/login",
        json={"email": "sv01@lhu.edu.vn", "password": "LhuStudent@2026!"},
    )
    assert locked.status_code == 429
    assert locked.json()["code"] == "ACCOUNT_LOCKED"


async def test_auth_google_oauth_flow(client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    async def _fake_verify(
        _id_token: str, settings: Settings | None = None
    ) -> auth_service.GoogleIdentity:
        return auth_service.GoogleIdentity(
            sub="google-sub-lhu-999",
            email="giangvien@lhu.edu.vn",
            full_name="Trần Minh Khoa",
            email_verified=True,
        )

    monkeypatch.setattr(auth_service, "verify_google_id_token", _fake_verify)

    res = await client.post(
        "/api/v1/auth/google",
        json={"id_token": "mock-google-id-token-string-longer-than-20-chars"},
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["user"]["email"] == "giangvien@lhu.edu.vn"
    assert data["user"]["lhu_verified_status"] == "VERIFIED"
    assert data["token_type"] == "Bearer"


async def test_campuses_seed_9_points_and_room_eligibility(
    client: AsyncClient, t04_settings: Settings
) -> None:
    admin_headers = _make_admin_headers(t04_settings)

    # 1. Seed 9 địa điểm LHU (Campus-First, idempotent, mặc định chưa gắn ghim)
    seed_1 = await client.post("/api/v1/campuses/seed-default", headers=admin_headers)
    assert seed_1.status_code == 200
    assert seed_1.json()["data"]["campuses_created"] == 9
    assert seed_1.json()["data"]["total_campuses"] == 9

    seed_2 = await client.post("/api/v1/campuses/seed-default", headers=admin_headers)
    assert seed_2.status_code == 200
    assert seed_2.json()["data"]["campuses_created"] == 0
    assert seed_2.json()["data"]["total_campuses"] == 9

    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    by_code = {c["short_code"]: c for c in campuses}
    assert set(by_code.keys()) == {"1", "2", "3", "4", "5", "6", "D", "K", "T"}
    assert by_code["3"]["status"] == "ACTIVE"
    assert by_code["4"]["status"] == "LOCKED"

    # 2. Phòng LAB mặc định delivery_enabled=False
    cs3_id = by_code["3"]["id"]
    lab_res = await client.post(
        f"/api/v1/campuses/{cs3_id}/locations",
        headers=admin_headers,
        json={"building": "B", "room_code": "B305", "location_type": "LAB"},
    )
    assert lab_res.status_code == 201
    lab = lab_res.json()["data"]
    assert lab["delivery_enabled"] is False

    # 3. Phòng học có khung giờ khóa (13:00-15:00 đang thi)
    room_res = await client.post(
        f"/api/v1/campuses/{cs3_id}/locations",
        headers=admin_headers,
        json={
            "building": "A",
            "room_code": "A204",
            "location_type": "CLASSROOM",
            "blocked_time_windows": [
                {"start": "13:00", "end": "15:00", "reason": "Đang thi học kỳ"}
            ],
        },
    )
    assert room_res.status_code == 201
    room_id = room_res.json()["data"]["id"]

    ok_slot = await client.get(
        f"/api/v1/campuses/locations/{room_id}/eligibility", params={"at_time": "12:15"}
    )
    assert ok_slot.status_code == 200
    assert ok_slot.json()["data"]["eligible"] is True

    blocked_slot = await client.get(
        f"/api/v1/campuses/locations/{room_id}/eligibility", params={"at_time": "13:30"}
    )
    assert blocked_slot.status_code == 200
    assert blocked_slot.json()["data"]["eligible"] is False
    assert "Đang thi" in blocked_slot.json()["data"]["reason"]


async def test_vendors_hybrid_commission_and_compliance(
    client: AsyncClient, t04_settings: Settings
) -> None:
    admin_headers = _make_admin_headers(t04_settings)

    # Chuẩn bị Cơ sở 3 & tài khoản chủ quán
    await client.post("/api/v1/campuses/seed-default", headers=admin_headers)
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")

    owner_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "comtam.coba@gmail.com",
            "password": "VendorPass@2026!",
            "full_name": "Cô Ba Cơm Tấm",
        },
    )
    owner_id = owner_reg.json()["data"]["user"]["id"]

    # 1. Admin tạo quán -> tự nâng quyền chủ quán sang VENDOR
    v_res = await client.post(
        "/api/v1/vendors",
        headers=admin_headers,
        json={
            "owner_user_id": owner_id,
            "name": "Cơm Tấm Cô Ba - Cổng CS3",
            "short_name": "Cô Ba",
            "vendor_type": "PARTNER",
            "campus_ids": [cs3_id],
            "map_x": 106.7991,
            "map_y": 10.9615,
        },
    )
    assert v_res.status_code == 201
    vendor = v_res.json()["data"]
    vendor_id = vendor["id"]
    assert vendor["campus_ids"] == [cs3_id]
    assert vendor["is_pinned"] is False
    assert vendor["current_commission_rate"] == 0.05

    # Chủ quán đăng nhập lại để nhận JWT với role VENDOR
    owner_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "comtam.coba@gmail.com", "password": "VendorPass@2026!"},
    )
    owner_token = owner_login.json()["data"]["access_token"]
    assert owner_login.json()["data"]["user"]["role"] == "VENDOR"
    owner_headers = {"Authorization": f"Bearer {owner_token}"}

    # 2. Chủ quán tự cập nhật trạng thái lớp 2 (OVERLOADED)
    st_res = await client.patch(
        f"/api/v1/vendors/{vendor_id}/status",
        headers=owner_headers,
        json={"vendor_status": "OVERLOADED", "reason": "Bếp đang đông đơn trưa"},
    )
    assert st_res.status_code == 200
    assert st_res.json()["data"]["vendor_status"] == "OVERLOADED"

    # 3. Admin chuyển chế độ Hybrid sang LHU_ASSISTED & cập nhật hoa hồng 0.06
    hyb_res = await client.patch(
        f"/api/v1/vendors/{vendor_id}/confirmation-mode",
        headers=admin_headers,
        json={"confirmation_mode": "LHU_ASSISTED", "reason": "Hỗ trợ xác nhận giờ cao điểm"},
    )
    assert hyb_res.status_code == 200
    assert hyb_res.json()["data"]["confirmation_mode"] == "LHU_ASSISTED"

    comm_res = await client.patch(
        f"/api/v1/vendors/{vendor_id}/commission",
        headers=admin_headers,
        json={"rate": 0.06, "reason": "Thỏa thuận quý mới"},
    )
    assert comm_res.status_code == 200
    hist_res = await client.get(
        f"/api/v1/vendors/{vendor_id}/commission-history", headers=owner_headers
    )
    assert hist_res.status_code == 200
    assert len(hist_res.json()["data"]) == 2

    # 4. Admin cập nhật Compliance -> số TK tự động che ****7890 & is_eligible=True
    comp_res = await client.put(
        f"/api/v1/vendors/{vendor_id}/compliance",
        headers=admin_headers,
        json={
            "ekyc_status": "VERIFIED",
            "legal_entity_info": "HKD Cơm Tấm Cô Ba",
            "food_safety_status": "VERIFIED",
            "contract_signed_at": datetime.now(UTC).isoformat(),
            "payout_bank_code": "VCB",
            "payout_bank_account": "01234567890",
        },
    )
    assert comp_res.status_code == 200
    comp = comp_res.json()["data"]
    assert comp["payout_bank_account_masked"] == "****7890"
    assert comp["is_eligible"] is True
