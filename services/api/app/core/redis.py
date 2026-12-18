"""Quản lý kết nối Redis Async & bộ đếm atomic cho Rate-Limit / Hold suất."""

from __future__ import annotations

import asyncio
import math
import time
from dataclasses import dataclass

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.config import Settings, get_settings

# Lua script đảm bảo thao tác INCR + đặt TTL là nguyên tử (chống race-condition)
_FIXED_WINDOW_LUA = """
local current = redis.call('INCR', KEYS[1])
if current == 1 then
    redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
return {current, ttl}
"""


@dataclass(frozen=True, slots=True)
class RateLimitResult:
    """Kết quả đánh giá 1 lượt truy cập từ bộ giới hạn tốc độ."""

    allowed: bool
    limit: int
    remaining: int
    reset_after_seconds: int


class InMemoryCounterStore:
    """Bộ đếm bộ nhớ tạm CHỈ dùng làm fallback cho môi trường development/test."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._buckets: dict[str, tuple[int, float]] = {}

    async def increment_window(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        now = time.monotonic()
        async with self._lock:
            count, expires_at = self._buckets.get(key, (0, 0.0))
            if now >= expires_at:
                count = 0
                expires_at = now + window_seconds

            count += 1
            self._buckets[key] = (count, expires_at)

            # Dọn bớt bucket hết hạn để tránh tăng RAM khi chạy test dài
            if len(self._buckets) > 2048:
                expired = [k for k, (_, exp) in self._buckets.items() if now >= exp]
                for k in expired:
                    self._buckets.pop(k, None)

        reset_after = max(1, math.ceil(expires_at - now))
        remaining = max(0, limit - count)
        return RateLimitResult(
            allowed=count <= limit,
            limit=limit,
            remaining=remaining,
            reset_after_seconds=reset_after,
        )

    async def peek_window(self, key: str, default_window_seconds: int = 60) -> tuple[int, int]:
        """Đọc số lượt hiện tại và số giây còn lại của bucket mà không tăng bộ đếm."""
        now = time.monotonic()
        async with self._lock:
            count, expires_at = self._buckets.get(key, (0, 0.0))
            if now >= expires_at:
                return 0, default_window_seconds
            return count, max(1, math.ceil(expires_at - now))

    async def reset(self) -> None:
        async with self._lock:
            self._buckets.clear()


class RedisManager:
    """Quản lý vòng đời kết nối Redis Async và fallback có kiểm soát."""

    def __init__(self) -> None:
        self._client: Redis | None = None
        self._memory_fallback = InMemoryCounterStore()
        self._allow_fallback: bool = True

    async def init(self, settings: Settings | None = None) -> None:
        cfg = settings or get_settings()
        self._allow_fallback = cfg.allow_in_memory_fallback
        if self._client is not None:
            return

        client = Redis.from_url(
            cfg.REDIS_URL,
            encoding="utf-8",
            decode_responses=True,
            socket_connect_timeout=1.5,
            socket_timeout=1.5,
        )
        try:
            await client.ping()
            self._client = client
        except RedisError:
            await client.aclose()
            self._client = None

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    @property
    def client(self) -> Redis | None:
        return self._client

    @property
    def memory_fallback(self) -> InMemoryCounterStore:
        return self._memory_fallback

    async def check_health(self) -> tuple[bool, str]:
        if self._client is None:
            if self._allow_fallback:
                return True, "in_memory_fallback"
            return False, "disconnected"
        try:
            await self._client.ping()
            return True, "ok"
        except RedisError as exc:
            return False, type(exc).__name__

    async def check_rate_limit(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        if self._client is not None:
            try:
                raw = await self._client.eval(
                    _FIXED_WINDOW_LUA,
                    1,
                    key,
                    window_seconds * 1000,
                )
                count = int(raw[0])
                ttl_ms = max(1, int(raw[1]))
                reset_after = max(1, math.ceil(ttl_ms / 1000))
                return RateLimitResult(
                    allowed=count <= limit,
                    limit=limit,
                    remaining=max(0, limit - count),
                    reset_after_seconds=reset_after,
                )
            except RedisError:
                if not self._allow_fallback:
                    raise

        if self._allow_fallback:
            return await self._memory_fallback.increment_window(key, limit, window_seconds)

        raise RuntimeError("Redis không khả dụng trong môi trường production")

    async def peek_rate_limit(self, key: str, default_window_seconds: int = 60) -> tuple[int, int]:
        """Đọc bộ đếm hiện tại & TTL còn lại (không tăng) để kiểm tra và hiển thị telemetry."""
        if self._client is not None:
            try:
                raw_val = await self._client.get(key)
                if raw_val is None:
                    return 0, default_window_seconds
                count = int(raw_val)
                ttl_ms = await self._client.pttl(key)
                reset_after = (
                    max(1, math.ceil(int(ttl_ms) / 1000))
                    if isinstance(ttl_ms, int) and ttl_ms > 0
                    else default_window_seconds
                )
                return count, reset_after
            except (RedisError, ValueError):
                if not self._allow_fallback:
                    raise

        if self._allow_fallback:
            return await self._memory_fallback.peek_window(key, default_window_seconds)

        return 0, default_window_seconds


redis_manager = RedisManager()
