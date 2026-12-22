"""Tiện ích đồng bộ cache Redis, header Cache-Control: no-store & Revalidate Storefront."""

from __future__ import annotations

import logging
from collections.abc import Sequence

import httpx
from fastapi import Response

from app.core.config import get_settings
from app.core.redis import redis_manager

logger = logging.getLogger("lhu_mini_mart.cache_sync")

NO_STORE_CACHE_CONTROL = "no-store, no-cache, must-revalidate, max-age=0"

CAMPUSES_REDIS_KEY_PREFIX = "lhu:config:campuses"
PRODUCTS_REDIS_KEY_PREFIX = "lhu:catalog:products"
SLOTS_REDIS_KEY_PREFIX = "lhu:allocation:slots"


def apply_no_store_headers(response: Response) -> None:
    """Gắn header chống cache HTTP cho các endpoint dữ liệu vận hành động."""
    response.headers["Cache-Control"] = NO_STORE_CACHE_CONTROL
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"


async def delete_redis_keys_by_prefix(prefix: str) -> int:
    """Xóa khóa chính và mọi khóa con theo prefix trên Redis (an toàn khi Redis tạm offline)."""
    client = redis_manager.client
    if client is None:
        return 0
    deleted = 0
    try:
        keys: list[str] = [prefix]
        async for key in client.scan_iter(match=f"{prefix}:*", count=100):
            keys.append(str(key))
        if keys:
            deleted = int(await client.delete(*keys) or 0)
    except Exception as exc:  # pragma: no cover - phòng lỗi mạng Redis
        logger.warning("Không thể xóa cache Redis prefix=%s: %s", prefix, exc)
    return deleted


async def invalidate_campuses_cache() -> int:
    """Xóa ngay toàn bộ cache Redis liên quan tới danh sách & trạng thái cơ sở."""
    return await delete_redis_keys_by_prefix(CAMPUSES_REDIS_KEY_PREFIX)


async def invalidate_products_cache() -> int:
    """Xóa ngay toàn bộ cache Redis liên quan tới danh sách & chi tiết sản phẩm."""
    return await delete_redis_keys_by_prefix(PRODUCTS_REDIS_KEY_PREFIX)


async def invalidate_slots_cache() -> int:
    """Xóa ngay toàn bộ cache Redis liên quan tới đợt giao hàng."""
    return await delete_redis_keys_by_prefix(SLOTS_REDIS_KEY_PREFIX)


async def trigger_customer_revalidate(
    paths: Sequence[str],
    tags: Sequence[str] | None = None,
) -> bool:
    """Gọi Next.js On-Demand Revalidate nếu đã cấu hình CUSTOMER_REVALIDATE_URL & secret."""
    cfg = get_settings()
    url = cfg.CUSTOMER_REVALIDATE_URL.strip()
    secret = cfg.REVALIDATE_SECRET.strip()
    if not url or not secret or cfg.APP_ENV == "test":
        return False

    payload: dict[str, list[str]] = {"paths": list(dict.fromkeys(paths))}
    if tags:
        payload["tags"] = list(dict.fromkeys(tags))

    try:
        async with httpx.AsyncClient(timeout=2.5) as client:
            res = await client.post(
                url,
                json=payload,
                headers={"x-revalidate-secret": secret},
            )
            if res.status_code >= 400:
                logger.warning(
                    "Revalidate storefront trả mã %s cho paths=%s",
                    res.status_code,
                    payload["paths"],
                )
                return False
            return True
    except Exception as exc:  # pragma: no cover - không chặn thao tác Admin khi storefront restart
        logger.warning("Không thể gọi revalidate storefront (%s): %s", url, exc)
        return False
