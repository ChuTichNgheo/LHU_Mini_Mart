"""Kiểm thử Upload ảnh WebP (local/R2 + CORS) & CRUD Thực đơn Quán (/api/v1/vendor/products)."""

from __future__ import annotations

import io
import sys
import types
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from PIL import Image
from pydantic import ValidationError
from sqlalchemy import select

from app.core.cache_sync import PRODUCTS_REDIS_KEY_PREFIX
from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.rbac import UserRole
from app.core.redis import redis_manager
from app.core.security import create_access_token
from app.core.storage import store_optimized_image
from app.main import create_app
from app.modules.allocation.models import DeliverySlot
from app.modules.inventory.models import SlotItemCap
from app.modules.orders.models import Order, OrderItem, VendorOrder

_VN_TZ = timezone(timedelta(hours=7))


def _make_image_bytes(fmt: str, color: tuple[int, int, int] = (10, 67, 150)) -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (640, 480), color=color)
    img.save(buf, format=fmt)
    return buf.getvalue()


@pytest.fixture
def menu_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "vendor_menu_crud.db"
    media_dir = tmp_path / "media_uploads"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "vendor-menu-crud-test-secret-min-32-chars!")
    monkeypatch.setenv("CORS_ORIGINS", "https://lhuminimart.id.vn,https://quanly.lhuminimart.id.vn")
    monkeypatch.setenv("MEDIA_STORAGE_BACKEND", "local")
    monkeypatch.setenv("MEDIA_LOCAL_DIR", str(media_dir))
    monkeypatch.setenv("MEDIA_PUBLIC_BASE_URL", "https://api.lhuminimart.id.vn/media")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "300")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def menu_app(menu_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(menu_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(menu_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=menu_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def _admin_headers(settings: Settings) -> dict[str, str]:
    token, _ = create_access_token(
        subject=uuid.uuid4(),
        role=UserRole.ADMIN.value,
        email="admin@lhuminimart.id.vn",
        settings=settings,
    )
    return {"Authorization": f"Bearer {token}"}


def test_production_media_config_rejects_localhost_and_missing_r2_url() -> None:
    with pytest.raises(ValidationError, match="MEDIA_PUBLIC_BASE_URL"):
        Settings(
            APP_ENV="production",
            APP_MODE="LIVE",
            JWT_SECRET="prod-secret-minimum-32-characters-long-ok",
            CORS_ORIGINS="https://lhuminimart.id.vn",
            CAPTCHA_PROVIDER="self_hosted",
            MEDIA_STORAGE_BACKEND="local",
            MEDIA_PUBLIC_BASE_URL="http://localhost:8000/media",
        )

    with pytest.raises(ValidationError, match="R2_PUBLIC_URL"):
        Settings(
            APP_ENV="production",
            APP_MODE="LIVE",
            JWT_SECRET="prod-secret-minimum-32-characters-long-ok",
            CORS_ORIGINS="https://lhuminimart.id.vn",
            CAPTCHA_PROVIDER="self_hosted",
            MEDIA_STORAGE_BACKEND="r2",
            R2_PUBLIC_URL="",
        )


async def test_media_upload_r2_mode_returns_public_url(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_s3 = MagicMock()
    fake_boto3 = types.ModuleType("boto3")
    fake_boto3.client = MagicMock(return_value=fake_s3)  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "boto3", fake_boto3)

    cfg = Settings(
        APP_ENV="test",
        JWT_SECRET="r2-test-secret-minimum-32-characters-ok",
        MEDIA_STORAGE_BACKEND="r2",
        R2_ACCOUNT_ID="acct123",
        R2_BUCKET_NAME="lhu-media",
        R2_ACCESS_KEY_ID="ak-test",
        R2_SECRET_ACCESS_KEY="sk-test",
        R2_PUBLIC_URL="https://cdn.lhuminimart.id.vn/",
    )
    asset = await store_optimized_image(_make_image_bytes("JPEG"), folder="products", settings=cfg)
    assert asset.backend == "r2"
    assert asset.format == "webp"
    assert asset.url.startswith("https://cdn.lhuminimart.id.vn/products/")
    assert asset.url.endswith(".webp")
    assert asset.thumbnail_url.endswith("_thumb.webp")
    assert fake_s3.put_object.call_count == 2


async def test_vendor_menu_crud_media_cors_cache_rbac_and_soft_delete(
    client: AsyncClient,
    menu_settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    admin_hdrs = _admin_headers(menu_settings)

    # Theo dõi số lần xóa cache Redis cho sản phẩm
    invalidated_prefixes: list[str] = []

    async def _track_delete(prefix: str) -> int:
        invalidated_prefixes.append(prefix)
        return 1

    monkeypatch.setattr("app.core.cache_sync.delete_redis_keys_by_prefix", _track_delete)

    # Seed cơ sở, danh mục & 1 đợt giao active
    await client.post("/api/v1/campuses/seed-default", headers=admin_hdrs)
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")

    await client.post("/api/v1/catalog/categories/seed-core", headers=admin_hdrs)
    cats_data = (await client.get("/api/v1/catalog/categories")).json()["data"]
    cats = {c["slug"]: c["id"] for c in cats_data}

    async with db_manager.session_factory() as session:
        slot = DeliverySlot(
            code="LUNCH_1200",
            label="Đợt Trưa",
            order_cutoff_at="11:30",
            collect_start_at="11:35",
            pickup_start_at="12:00",
            pickup_end_at="12:30",
            reminder_at="12:15",
            is_active=True,
        )
        session.add(slot)
        await session.commit()
        slot_id = slot.id

    # Tạo 2 quán đối tác: Vendor A & Vendor B
    va_res = await client.post(
        "/api/v1/vendors/admin/provision",
        headers=admin_hdrs,
        json={
            "owner_full_name": "Chủ Quán A",
            "owner_email": "quana@lhu-partner.vn",
            "name": "Cơm Tấm Quán A",
            "short_name": "Quán A",
            "vendor_type": "PARTNER",
            "campus_ids": [cs3_id],
        },
    )
    assert va_res.status_code == 201
    va = va_res.json()["data"]
    va_id = va["vendor"]["id"]
    va_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "quana@lhu-partner.vn", "password": va["issued_password"]},
    )
    va_hdrs = {"Authorization": f"Bearer {va_login.json()['data']['access_token']}"}

    vb_res = await client.post(
        "/api/v1/vendors/admin/provision",
        headers=admin_hdrs,
        json={
            "owner_full_name": "Chủ Quán B",
            "owner_email": "quanb@lhu-partner.vn",
            "name": "Trà Sữa Quán B",
            "short_name": "Quán B",
            "vendor_type": "PARTNER",
            "campus_ids": [cs3_id],
        },
    )
    assert vb_res.status_code == 201
    vb = vb_res.json()["data"]
    vb_id = vb["vendor"]["id"]
    vb_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "quanb@lhu-partner.vn", "password": vb["issued_password"]},
    )
    vb_hdrs = {"Authorization": f"Bearer {vb_login.json()['data']['access_token']}"}

    # 1. Upload JPG/PNG/WebP thành công & dùng MEDIA_PUBLIC_BASE_URL (không hardcode localhost)
    for filename, fmt, mime in (
        ("com-suon.jpg", "JPEG", "image/jpeg"),
        ("com-ga.png", "PNG", "image/png"),
        ("bun-bo.webp", "WEBP", "image/webp"),
    ):
        up = await client.post(
            "/api/v1/media/upload?folder=products",
            headers=va_hdrs,
            files={"file": (filename, _make_image_bytes(fmt), mime)},
        )
        assert up.status_code == 201, up.text
        asset = up.json()["data"]
        assert asset["format"] == "webp"
        assert asset["backend"] == "local"
        assert asset["url"].startswith("https://api.lhuminimart.id.vn/media/products/")
        assert "localhost:8000" not in asset["url"]
        if fmt == "JPEG":
            uploaded_key = asset["object_key"]
            uploaded_url = asset["url"]

    # Từ chối GIF & file rác không phải ảnh
    bad_gif = await client.post(
        "/api/v1/media/upload?folder=products",
        headers=va_hdrs,
        files={"file": ("anim.gif", _make_image_bytes("GIF"), "image/gif")},
    )
    assert bad_gif.status_code == 400
    assert bad_gif.json()["code"] == "UNSUPPORTED_IMAGE_FORMAT"

    bad_txt = await client.post(
        "/api/v1/media/upload?folder=products",
        headers=va_hdrs,
        files={"file": ("fake.png", b"not-an-image", "image/png")},
    )
    assert bad_txt.status_code == 400
    assert bad_txt.json()["code"] == "INVALID_IMAGE_FILE"

    # Kiểm tra static mount /media/* trả CORS header cho customer & management
    for origin in ("https://lhuminimart.id.vn", "https://quanly.lhuminimart.id.vn"):
        img_res = await client.get(f"/media/{uploaded_key}", headers={"Origin": origin})
        assert img_res.status_code == 200
        assert img_res.headers.get("access-control-allow-origin") == origin
        assert img_res.headers.get("cross-origin-resource-policy") == "cross-origin"

    # 2. Vendor A tạo món mới có ảnh gallery_urls & số suất/đợt
    invalidated_prefixes.clear()
    create_res = await client.post(
        "/api/v1/vendor/products",
        headers=va_hdrs,
        json={
            "name": "Cơm Tấm Sườn Bì Chả",
            "base_price": 28000,
            "category_id": cats["food"],
            "description": "Sườn nướng mật ong kèm bì chả trứng",
            "gallery_urls": [uploaded_url],
            "max_portions": 30,
            "is_active": True,
        },
    )
    assert create_res.status_code == 201, create_res.text
    prod_a = create_res.json()["data"]
    prod_a_id = prod_a["id"]
    assert prod_a["vendor_id"] == va_id
    assert prod_a["source_type"] == "PARTNER_FOOD"
    assert prod_a["gallery_urls"] == [uploaded_url]
    assert prod_a["image_url"] == uploaded_url
    assert prod_a["max_portions"] == 30
    assert PRODUCTS_REDIS_KEY_PREFIX in invalidated_prefixes

    # Giả lập đã bán 5 suất hôm nay -> tăng max_portions lên 40, sold_portions PHẢI giữ nguyên 5
    today = datetime.now(_VN_TZ).date()
    async with db_manager.session_factory() as session:
        cap = (
            await session.execute(
                select(SlotItemCap).where(
                    SlotItemCap.slot_id == slot_id,
                    SlotItemCap.service_date == today,
                    SlotItemCap.product_id == uuid.UUID(prod_a_id),
                )
            )
        ).scalar_one()
        cap.sold_portions = 5
        await session.commit()

    # 3. Vendor A sửa giá, đổi tên, tăng suất -> đồng bộ ngay sang Customer catalog
    invalidated_prefixes.clear()
    patch_res = await client.patch(
        f"/api/v1/vendor/products/{prod_a_id}",
        headers=va_hdrs,
        json={
            "name": "Cơm Tấm Sườn Đặc Biệt",
            "base_price": 32000,
            "category_id": cats["food"],
            "max_portions": 40,
        },
    )
    assert patch_res.status_code == 200
    updated_a = patch_res.json()["data"]
    assert updated_a["name"] == "Cơm Tấm Sườn Đặc Biệt"
    assert updated_a["base_price"] == 32000
    assert updated_a["max_portions"] == 40
    assert PRODUCTS_REDIS_KEY_PREFIX in invalidated_prefixes

    async with db_manager.session_factory() as session:
        cap_after = (
            await session.execute(
                select(SlotItemCap).where(
                    SlotItemCap.slot_id == slot_id,
                    SlotItemCap.service_date == today,
                    SlotItemCap.product_id == uuid.UUID(prod_a_id),
                )
            )
        ).scalar_one()
        assert cap_after.sold_portions == 5
        assert cap_after.max_portions == 40

    cust_list = (await client.get("/api/v1/catalog/products")).json()["data"]
    cust_prod = next(p for p in cust_list if p["id"] == prod_a_id)
    assert cust_prod["name"] == "Cơm Tấm Sườn Đặc Biệt"
    assert cust_prod["base_price"] == 32000
    assert cust_prod["gallery_urls"] == [uploaded_url]

    # 4. Vendor B tạo món riêng; Vendor A KHÔNG được tạo/sửa/xóa món của Vendor B (403)
    cross_create = await client.post(
        "/api/v1/vendor/products",
        headers=va_hdrs,
        json={
            "vendor_id": vb_id,
            "name": "Hack Quán B",
            "base_price": 10000,
            "category_id": cats["drinks"],
        },
    )
    assert cross_create.status_code == 403

    prod_b_res = await client.post(
        "/api/v1/vendor/products",
        headers=vb_hdrs,
        json={
            "name": "Trà Đào Cam Sả",
            "base_price": 22000,
            "category_id": cats["drinks"],
            "is_active": True,
        },
    )
    assert prod_b_res.status_code == 201
    prod_b_id = prod_b_res.json()["data"]["id"]

    cross_patch = await client.patch(
        f"/api/v1/vendor/products/{prod_b_id}",
        headers=va_hdrs,
        json={"base_price": 1000},
    )
    assert cross_patch.status_code == 403

    cross_delete = await client.delete(
        f"/api/v1/vendor/products/{prod_b_id}",
        headers=va_hdrs,
    )
    assert cross_delete.status_code == 403

    # Admin sửa được món của Vendor B
    admin_patch = await client.patch(
        f"/api/v1/vendor/products/{prod_b_id}",
        headers=admin_hdrs,
        json={"base_price": 24000},
    )
    assert admin_patch.status_code == 200
    assert admin_patch.json()["data"]["base_price"] == 24000

    # 5. Vendor A gạt Hết (is_active=False) -> ẩn khỏi Customer nhưng vẫn còn trong thực đơn Quán
    sold_out_res = await client.patch(
        f"/api/v1/vendor/products/{prod_a_id}",
        headers=va_hdrs,
        json={"is_active": False},
    )
    assert sold_out_res.status_code == 200
    assert sold_out_res.json()["data"]["is_active"] is False

    cust_after_off = (await client.get("/api/v1/catalog/products")).json()["data"]
    assert all(p["id"] != prod_a_id for p in cust_after_off)

    menu_off_res = await client.get("/api/v1/vendor/products", headers=va_hdrs)
    vendor_menu_after_off = menu_off_res.json()["data"]
    assert any(p["id"] == prod_a_id and p["is_active"] is False for p in vendor_menu_after_off)

    # 6. Tạo đơn hàng cũ tham chiếu prod_a -> Xóa mềm vẫn thành công và không làm vỡ đơn cũ
    async with db_manager.session_factory() as session:
        order = Order(
            idempotency_key=f"idem-{uuid.uuid4().hex}",
            short_code="042",
            customer_id=uuid.UUID(va["account"]["user_id"]),
            delivery_mode="BATCH",
            campus_id=uuid.UUID(cs3_id),
            slot_id=slot_id,
            service_date=today,
            items_subtotal=32000,
            discount_amount=0,
            shipping_fee=3000,
            total_amount=35000,
            payment_method="COD",
            payment_status="PAID",
            order_status="COMPLETED",
        )
        session.add(order)
        await session.flush()
        vo = VendorOrder(
            order_id=order.id,
            vendor_id=uuid.UUID(va_id),
            short_code="042",
            subtotal=32000,
            commission_rate_snapshot=0.05,
            commission_amount=1600,
            net_vendor_amount=30400,
            prep_status="READY",
        )
        session.add(vo)
        await session.flush()
        oi = OrderItem(
            vendor_order_id=vo.id,
            product_id=uuid.UUID(prod_a_id),
            product_name="Cơm Tấm Sườn Đặc Biệt",
            qty=1,
            unit_price=32000,
            capacity_units_total=1,
        )
        session.add(oi)
        await session.commit()
        order_item_id = oi.id

    invalidated_prefixes.clear()
    del_res = await client.delete(f"/api/v1/vendor/products/{prod_a_id}", headers=va_hdrs)
    assert del_res.status_code == 200
    assert del_res.json()["data"]["is_active"] is False
    assert del_res.json()["data"]["deleted_at"] is not None
    assert PRODUCTS_REDIS_KEY_PREFIX in invalidated_prefixes

    # Biến mất khỏi cả thực đơn Quán lẫn trang Khách
    menu_del_res = await client.get("/api/v1/vendor/products", headers=va_hdrs)
    vendor_menu_after_del = menu_del_res.json()["data"]
    assert all(p["id"] != prod_a_id for p in vendor_menu_after_del)
    cust_after_del = (await client.get("/api/v1/catalog/products")).json()["data"]
    assert all(p["id"] != prod_a_id for p in cust_after_del)
    # Đơn cũ vẫn nguyên vẹn
    async with db_manager.session_factory() as session:
        kept_item = await session.get(OrderItem, order_item_id)
        assert kept_item is not None
        assert kept_item.product_name == "Cơm Tấm Sườn Đặc Biệt"

    # 7. Tài khoản quán bị khóa -> không được upload ảnh hay sửa món
    await client.patch(
        f"/api/v1/vendors/{va_id}/account-status",
        headers=admin_hdrs,
        json={"is_active": False, "pause_vendor_when_locking": True},
    )
    locked_upload = await client.post(
        "/api/v1/media/upload?folder=products",
        headers=va_hdrs,
        files={"file": ("locked.png", _make_image_bytes("PNG"), "image/png")},
    )
    assert locked_upload.status_code == 401
    assert locked_upload.json()["code"] == "ACCOUNT_DISABLED"

    locked_create = await client.post(
        "/api/v1/vendor/products",
        headers=va_hdrs,
        json={"name": "Món Khi Bị Khóa", "base_price": 20000, "category_id": cats["food"]},
    )
    assert locked_create.status_code == 401
    assert locked_create.json()["code"] == "ACCOUNT_DISABLED"
