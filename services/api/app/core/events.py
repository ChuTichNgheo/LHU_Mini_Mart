"""Realtime Event Bus cho SSE (Thanh toán VietQR live & Admin Tactical Map live)."""

from __future__ import annotations

import asyncio
import json
import logging
from collections import defaultdict
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any

logger = logging.getLogger("lhu_mini_mart.events")


class RealtimeEventBus:
    """Pub/Sub đa kênh siêu nhẹ: fan-out trực tiếp bằng asyncio.Queue (+ hỗ trợ Redis Pub/Sub)."""

    def __init__(self) -> None:
        self._subscribers: dict[str, set[asyncio.Queue[dict[str, Any]]]] = defaultdict(set)

    @property
    def active_subscriber_count(self) -> int:
        return sum(len(qset) for qset in self._subscribers.values())

    @property
    def active_channels(self) -> list[str]:
        return [ch for ch, qset in self._subscribers.items() if qset]

    async def publish(self, channel: str, event_type: str, data: dict[str, Any]) -> int:
        """Phát một sự kiện tới tất cả subscriber đang nghe kênh này."""
        envelope = {
            "event": event_type,
            "channel": channel,
            "timestamp": datetime.now(UTC).isoformat(),
            "data": data,
        }
        queues = list(self._subscribers.get(channel, ()))
        delivered = 0
        for queue in queues:
            try:
                queue.put_nowait(envelope)
                delivered += 1
            except asyncio.QueueFull:
                logger.warning("Dropping SSE event for slow subscriber on channel=%s", channel)
        return delivered

    async def subscribe(
        self,
        channel: str,
        *,
        heartbeat_seconds: float = 15.0,
        max_events: int | None = None,
    ) -> AsyncIterator[str]:
        """Async generator xuất chuỗi định dạng chuẩn Server-Sent Events (text/event-stream)."""
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=100)
        self._subscribers[channel].add(queue)
        emitted = 0
        try:
            while True:
                if max_events is not None and emitted >= max_events:
                    break
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=heartbeat_seconds)
                    event_name = msg.get("event", "message")
                    payload_str = json.dumps(msg, ensure_ascii=False, default=str)
                    yield f"event: {event_name}\ndata: {payload_str}\n\n"
                    emitted += 1
                except TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            self._subscribers[channel].discard(queue)
            if not self._subscribers[channel]:
                self._subscribers.pop(channel, None)


def payment_order_channel(order_id: str) -> str:
    return f"payment:order:{order_id}"


OPS_LIVE_CHANNEL = "ops:live"

event_bus = RealtimeEventBus()
