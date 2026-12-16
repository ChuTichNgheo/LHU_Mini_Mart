"""Tiện ích tạo URL slug chuẩn SEO hỗ trợ tiếng Việt có dấu."""

from __future__ import annotations

import re
import unicodedata

_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")
_MULTI_DASH_RE = re.compile(r"-{2,}")


def slugify_vi(text: str, *, max_length: int = 120) -> str:
    """Chuyển chuỗi tiếng Việt thành slug chữ thường không dấu, nối bằng dấu gạch ngang."""
    normalized = text.strip().replace("đ", "d").replace("Đ", "D")
    decomposed = unicodedata.normalize("NFKD", normalized)
    ascii_only = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    lowered = ascii_only.lower()
    dashed = _NON_ALNUM_RE.sub("-", lowered)
    cleaned = _MULTI_DASH_RE.sub("-", dashed).strip("-")
    if not cleaned:
        return "item"
    return cleaned[:max_length].rstrip("-")
