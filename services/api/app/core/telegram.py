"""Telegram Ops Bot — Bắn cảnh báo vận hành & lỗi trực tiếp về điện thoại Solo Founder."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Literal

import httpx

from app.core.config import Settings, get_settings

logger = logging.getLogger("lhu_mini_mart.telegram")

AlertSeverity = Literal["INFO", "SUCCESS", "WARNING", "CRITICAL"]

_SEVERITY_ICON: dict[AlertSeverity, str] = {
    "INFO": "ℹ️",
    "SUCCESS": "✅",
    "WARNING": "⚠️",
    "CRITICAL": "🚨",
}


@dataclass(frozen=True, slots=True)
class TelegramSendResult:
    sent: bool
    configured: bool
    detail: str


async def send_telegram_alert(
    title: str,
    body: str,
    *,
    severity: AlertSeverity = "INFO",
    settings: Settings | None = None,
) -> TelegramSendResult:
    """Gửi tin nhắn cảnh báo tới Telegram Bot riêng; tự bỏ qua êm nếu chưa cấu hình token."""
    cfg = settings or get_settings()
    token = cfg.TELEGRAM_BOT_TOKEN.strip()
    chat_id = cfg.TELEGRAM_CHAT_ID.strip()
    if not token or not chat_id:
        return TelegramSendResult(
            sent=False,
            configured=False,
            detail="Chưa cấu hình TELEGRAM_BOT_TOKEN hoặc TELEGRAM_CHAT_ID trong .env",
        )

    icon = _SEVERITY_ICON.get(severity, "ℹ️")
    text = f"{icon} <b>LHU Mini Mart · {title}</b>\n{body}"
    url = f"https://api.telegram.org/bot{token}/sendMessage"

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                url,
                json={
                    "chat_id": chat_id,
                    "text": text,
                    "parse_mode": "HTML",
                    "disable_web_page_preview": True,
                },
            )
        if resp.status_code == 200:
            return TelegramSendResult(sent=True, configured=True, detail="Đã gửi tới Telegram Bot")
        logger.warning("Telegram API trả về %s: %s", resp.status_code, resp.text[:200])
        return TelegramSendResult(
            sent=False,
            configured=True,
            detail=f"Telegram API lỗi HTTP {resp.status_code}",
        )
    except httpx.HTTPError as exc:
        logger.warning("Không thể kết nối Telegram API: %s", exc)
        return TelegramSendResult(
            sent=False,
            configured=True,
            detail=f"Lỗi kết nối Telegram: {exc}",
        )
