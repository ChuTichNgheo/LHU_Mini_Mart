"""Kiểm thử Auth nâng cấp (Gmail register + campus, weak password, lockout, /auth/config),
Promotions seed-default & Blog related posts fallback cho buổi thuyết trình.
"""

from __future__ import annotations

import uuid
from pathlib import Path

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.feature_flags import parse_feature_flags
from app.core.rbac import UserRole
from app.core.redis import redis_manager
from app.core.security import create_access_token
from app.main import create_app


@pytest.fixture
def pres_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "presentation_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "presentation-test-secret-key-min-32-characters!!")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "500")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def pres_app(pres_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(pres_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(pres_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=pres_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def _admin_headers(settings: Settings) -> dict[str, str]:
    token, _ = create_access_token(
        subject=uuid.uuid4(),
        role=UserRole.ADMIN.value,
        email="admin@lhu.edu.vn",
        settings=settings,
    )
    return {"Authorization": f"Bearer {token}"}


def test_parse_feature_flags_partial_fallback_uses_field_defaults() -> None:
    parsed = parse_feature_flags({"enable_student_shop": True, "enable_reviews": "invalid"})
    assert parsed.enable_student_shop is True
    assert parsed.enable_express_delivery is False
    assert parsed.enable_ai_assistant is True
    assert parsed.enable_blog_cms is True
    assert parsed.enable_reviews is True
    assert parsed.enable_admin_map_home is True
    assert parsed.enable_promotions is True


async def test_auth_gmail_register_weak_passwords_duplicate_login_lockout_and_promotions(
    client: AsyncClient, pres_settings: Settings
) -> None:
    admin = _admin_headers(pres_settings)

    # Seed 9 cơ sở để lấy default_campus_id hợp lệ
    seed_campuses = await client.post("/api/v1/campuses/seed-default", headers=admin)
    assert seed_campuses.status_code == 200
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")

    # 1. Reject mọi loại mật khẩu yếu -> 400 WEAK_PASSWORD kèm tiếng Việt & violations
    for weak_pw in ("12345", "weakpassword", "NoSpecial123", "noupper123!"):
        res = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "sv.demo@gmail.com",
                "password": weak_pw,
                "full_name": "Trần Minh Quân",
            },
        )
        assert res.status_code == 400, f"Expected 400 for {weak_pw!r}, got {res.status_code}"
        body = res.json()
        assert body["code"] == "WEAK_PASSWORD"
        assert "Mật khẩu" in body["message"]
        assert isinstance(body["details"]["violations"], list)
        assert len(body["details"]["violations"]) >= 1

    # 2. default_campus_id không tồn tại -> 400 INVALID_CAMPUS
    bad_campus_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "sv.demo@gmail.com",
            "password": "LhuDemo@2026!",
            "full_name": "Trần Minh Quân",
            "default_campus_id": str(uuid.uuid4()),
        },
    )
    assert bad_campus_res.status_code == 400
    assert bad_campus_res.json()["code"] == "INVALID_CAMPUS"

    # 3. Đăng ký thành công bằng Gmail + phone + default_campus_id
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "SV.Demo@gmail.com",
            "password": "LhuDemo@2026!",
            "full_name": "Trần Minh Quân",
            "phone": "0912345678",
            "default_campus_id": cs3_id,
        },
    )
    assert reg_res.status_code == 201
    reg_data = reg_res.json()["data"]
    assert reg_data["access_token"]
    assert reg_data["user"]["email"] == "sv.demo@gmail.com"
    assert reg_data["user"]["role"] == "CUSTOMER"
    assert reg_data["user"]["phone"] == "0912345678"
    assert reg_data["user"]["default_campus_id"] == cs3_id

    # 4. Trùng email -> 409 EMAIL_ALREADY_EXISTS
    dup_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "sv.demo@gmail.com",
            "password": "LhuDemo@2026!",
            "full_name": "Người Trùng Email",
        },
    )
    assert dup_res.status_code == 409
    assert dup_res.json()["code"] == "EMAIL_ALREADY_EXISTS"
    assert "đã được đăng ký" in dup_res.json()["message"]

    # 5. Đăng nhập thành công với Gmail + password -> 200 + JWT
    login_ok = await client.post(
        "/api/v1/auth/login",
        json={"email": "sv.demo@gmail.com", "password": "LhuDemo@2026!"},
    )
    assert login_ok.status_code == 200
    cust_token = login_ok.json()["data"]["access_token"]
    cust_headers = {"Authorization": f"Bearer {cust_token}"}

    # 6. Seed default promotions idempotent (LHU10K, SINHVIEN) & Gmail user áp mã thành công
    seed_1 = await client.post("/api/v1/promotions/seed-default", headers=admin)
    assert seed_1.status_code == 200
    assert seed_1.json()["data"]["created"] == 2
    assert set(seed_1.json()["data"]["codes"]) == {"LHU10K", "SINHVIEN"}

    seed_2 = await client.post("/api/v1/promotions/seed-default", headers=admin)
    assert seed_2.status_code == 200
    assert seed_2.json()["data"]["created"] == 0
    assert seed_2.json()["data"]["updated"] == 2

    apply_10k = await client.post(
        "/api/v1/promotions/apply",
        headers=cust_headers,
        json={"code": "LHU10K", "subtotal_vnd": 35000},
    )
    assert apply_10k.status_code == 200
    assert apply_10k.json()["data"]["applied"] is True
    assert apply_10k.json()["data"]["discount_vnd"] == 10000
    assert apply_10k.json()["data"]["final_subtotal_vnd"] == 25000

    apply_sv = await client.post(
        "/api/v1/promotions/apply",
        headers=cust_headers,
        json={"code": "SINHVIEN", "subtotal_vnd": 40000},
    )
    assert apply_sv.status_code == 200
    assert apply_sv.json()["data"]["applied"] is True
    assert apply_sv.json()["data"]["discount_vnd"] == 6000
    assert apply_sv.json()["data"]["final_subtotal_vnd"] == 34000

    # 7. Sai mật khẩu 1..4 trả 401 kèm số lần sai/còn lại, lần 5 trả 401 khóa 15p, lần 6 trả 429
    # Reset bộ đếm rate-limit IP của cửa sổ test trước khi kiểm thử lockout 6 lần liên tiếp
    await redis_manager.memory_fallback.reset()
    for attempt in range(1, 5):
        wrong = await client.post(
            "/api/v1/auth/login",
            json={"email": "sv.demo@gmail.com", "password": "WrongPassword@9"},
        )
        assert wrong.status_code == 401
        body = wrong.json()
        assert body["code"] == "INVALID_CREDENTIALS"
        remaining = 5 - attempt
        assert f"sai {attempt}/5 lần, còn {remaining} lần thử" in body["message"]
        assert body["details"]["failed_attempts"] == attempt
        assert body["details"]["remaining_attempts"] == remaining
        assert body["details"]["locked"] is False

    fifth = await client.post(
        "/api/v1/auth/login",
        json={"email": "sv.demo@gmail.com", "password": "WrongPassword@9"},
    )
    assert fifth.status_code == 401
    fifth_body = fifth.json()
    assert fifth_body["code"] == "INVALID_CREDENTIALS"
    assert "5/5 lần" in fifth_body["message"]
    assert "15 phút" in fifth_body["message"]
    assert fifth_body["details"]["locked"] is True
    assert fifth_body["details"]["locked_minutes"] == 15

    sixth = await client.post(
        "/api/v1/auth/login",
        json={"email": "sv.demo@gmail.com", "password": "LhuDemo@2026!"},
    )
    assert sixth.status_code == 429
    sixth_body = sixth.json()
    assert sixth_body["code"] == "ACCOUNT_LOCKED"
    assert "tạm khóa" in sixth_body["message"]
    assert sixth_body["details"]["remaining_seconds"] > 0
    assert sixth_body["details"]["remaining_minutes"] >= 1
    assert sixth_body["details"]["max_attempts"] == 5


async def test_auth_public_config_google_toggle(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Khi GOOGLE_CLIENT_ID rỗng -> google_oauth_enabled == False
    res_off = await client.get("/api/v1/auth/config")
    assert res_off.status_code == 200
    data_off = res_off.json()["data"]
    assert data_off["google_oauth_enabled"] is False
    assert data_off["google_client_id"] is None
    assert data_off["max_failed_login_attempts"] == 5
    assert data_off["account_lockout_minutes"] == 15

    # Khi GOOGLE_CLIENT_ID được thiết lập -> google_oauth_enabled == True
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "demo-client-id.apps.googleusercontent.com")
    get_settings.cache_clear()
    try:
        res_on = await client.get("/api/v1/auth/config")
        assert res_on.status_code == 200
        data_on = res_on.json()["data"]
        assert data_on["google_oauth_enabled"] is True
        assert data_on["google_client_id"] == "demo-client-id.apps.googleusercontent.com"
    finally:
        get_settings.cache_clear()


async def test_blog_related_posts_fallback_fills_up_to_four(
    client: AsyncClient, pres_settings: Settings
) -> None:
    admin = _admin_headers(pres_settings)
    posts_to_create = [
        ("bai-chuyen-muc-rieng", "cam-nang-lhu-mini-mart"),
        ("bai-an-uong-1", "an-gi-quanh-lhu"),
        ("bai-an-uong-2", "an-gi-quanh-lhu"),
        ("bai-hoc-tap-1", "goc-hoc-tap-mua-thi"),
        ("bai-do-an-vat-1", "do-an-vat-nuoc-uong"),
    ]
    for idx, (slug, cat) in enumerate(posts_to_create, start=1):
        res = await client.post(
            "/api/v1/blog/posts",
            headers=admin,
            json={
                "slug": slug,
                "title": f"Bài viết mẫu số {idx} dành cho sinh viên LHU",
                "excerpt": f"Đoạn tóm tắt ngắn gọn cho bài viết số {idx} trên LHU Mini Mart.",
                "content_markdown": f"Nội dung chi tiết bài viết số {idx}. " * 5,
                "category_slug": cat,
                "cover_image_url": f"https://cdn.lhu.edu.vn/blog/p{idx}.jpg",
                "cover_image_credit": "Ảnh LHU Mini Mart",
                "meta_title": f"Bài viết mẫu số {idx}",
                "meta_description": f"Mô tả chuẩn SEO cho bài viết mẫu số {idx} tại LHU Mini Mart.",
                "status": "PUBLISHED",
            },
        )
        assert res.status_code == 201

    detail = await client.get("/api/v1/blog/posts/bai-chuyen-muc-rieng")
    assert detail.status_code == 200
    related = detail.json()["data"]["related_posts"]
    assert len(related) == 4
    assert all(r["slug"] != "bai-chuyen-muc-rieng" for r in related)
