"""Client gọi Google Gemini Developer API (hỗ trợ cả khóa `AIza...` lẫn `AQ.`).

Thiết kế bền vững cho Trợ lý AI LHU Mini Mart (Production):
- Chấp nhận cả Google AI Studio API Key chuẩn (`AIza...`) lẫn Auth Key mới (`AQ.`),
  gửi qua header `x-goog-api-key` tới
  `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`.
- Ưu tiên `GEMINI_MODEL` từ `.env`, mặc định `gemini-3.1-flash-lite` (đã đo nhanh & ổn định
  nhất cho cả Chat, Structured JSON và Vision) kèm fallback `gemini-3.5-flash-lite`,
  `gemini-flash-lite-latest`, `gemini-flash-latest`.
- Tự chữa lành (self-healing):
  * Cooldown 30 phút cho model trả `404 NOT_FOUND`, 2 phút cho `429`/`503`/timeout.
  * Ghi nhớ model hoạt động gần nhất để bỏ qua model lỗi ở các lượt kế tiếp.
  * Nếu toàn bộ model cấu hình đều trả `404`, tự gọi `GET /v1beta/models` (cache 15 phút)
    để tìm model Flash/Flash-Lite còn sống thay vì báo lỗi chết.
- Timeout từng lượt 7 giây trong ngân sách cứng 15 giây tổng -> một model chậm/treo sẽ
  tự chuyển ngay sang model dự phòng kế tiếp.
- Structured JSON + lọc UUID sản phẩm thật chống bịa đặt.
"""

from __future__ import annotations

import base64
import json
import logging
import os
import time
from dataclasses import dataclass, field
from typing import Literal

import httpx

from app.core.config import Settings
from app.modules.ai_assistant.schemas import AiChatHistoryTurn, AiConfidenceLevel, AiSuggestedItem

logger = logging.getLogger("lhu_mini_mart.ai.gemini")

_GENAI_DEV_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
_DEFAULT_MODEL = "gemini-3.1-flash-lite"
_FALLBACK_MODELS = (
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
)
# Model đã ngừng phục vụ cho key mới trên v1beta -> tự chuyển sang danh sách 3.x đang sống
_INVALID_OR_DEPRECATED_MODELS = frozenset(
    {
        "gemini-1.0-pro",
        "gemini-pro",
        "gemini-1.5-flash",
        "gemini-1.5-pro",
        "gemini-2.0-flash",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
    }
)
_EXCLUDED_DISCOVERY_TOKENS = (
    "tts",
    "image",
    "transcribe",
    "live",
    "audio",
    "robotics",
    "computer-use",
    "deep-research",
    "nano-banana",
    "lyria",
    "antigravity",
    "embedding",
    "omni",
    "customtools",
    "aqa",
)
_HARD_TIMEOUT_SECONDS = 15.0
_PER_ATTEMPT_TIMEOUT_SECONDS = 7.0
_CONNECT_TIMEOUT_SECONDS = 4.0
_NOT_FOUND_COOLDOWN_SECONDS = 30 * 60
_TRANSIENT_COOLDOWN_SECONDS = 2 * 60
_DISCOVERY_CACHE_TTL_SECONDS = 15 * 60

# Trạng thái sức khỏe model lưu trong bộ nhớ process (tự làm mới khi hết TTL)
_model_cooldown_until: dict[str, float] = {}
_last_working_model: str | None = None
_discovered_models_cache: tuple[float, list[str]] = (0.0, [])


def reset_model_health_cache() -> None:
    """Xóa cache sức khỏe model & kết quả auto-discovery (dùng cho test)."""
    global _last_working_model, _discovered_models_cache
    _model_cooldown_until.clear()
    _last_working_model = None
    _discovered_models_cache = (0.0, [])


def _mark_model_cooldown(model_name: str, seconds: float) -> None:
    _model_cooldown_until[model_name] = time.monotonic() + seconds


def _mark_model_healthy(model_name: str) -> None:
    global _last_working_model
    _model_cooldown_until.pop(model_name, None)
    _last_working_model = model_name


def _is_model_in_cooldown(model_name: str, now: float | None = None) -> bool:
    current = time.monotonic() if now is None else now
    expires_at = _model_cooldown_until.get(model_name)
    if expires_at is None:
        return False
    if current >= expires_at:
        _model_cooldown_until.pop(model_name, None)
        return False
    return True


def _prioritize_models(candidates: list[str]) -> list[str]:
    """Đưa model khỏe gần nhất lên đầu, đẩy các model đang cooldown xuống cuối."""
    now = time.monotonic()
    healthy: list[str] = []
    cooling: list[str] = []
    for name in candidates:
        if _is_model_in_cooldown(name, now):
            cooling.append(name)
        else:
            healthy.append(name)

    if _last_working_model and _last_working_model in healthy:
        healthy.remove(_last_working_model)
        healthy.insert(0, _last_working_model)

    return healthy if healthy else cooling


def _score_discovered_model(name: str) -> tuple[int, int, str]:
    lower = name.lower()
    is_lite = 0 if "flash-lite" in lower else 1
    is_preview = 1 if "preview" in lower else 0
    return (is_lite, is_preview, lower)


async def _discover_live_flash_models(
    client: httpx.AsyncClient,
    api_key: str,
    deadline: float,
    already_tried: set[str],
) -> list[str]:
    """Tự dò model Flash/Flash-Lite khả dụng qua GET /v1beta/models khi fallback đều 404."""
    global _discovered_models_cache
    now = time.monotonic()
    cached_at, cached_models = _discovered_models_cache
    if cached_models and (now - cached_at) < _DISCOVERY_CACHE_TTL_SECONDS:
        return [m for m in cached_models if m not in already_tried]

    req_timeout = _build_remaining_timeout(deadline, max_attempt_seconds=5.0)
    if req_timeout is None:
        return []

    try:
        response = await client.get(
            f"{_GENAI_DEV_BASE}?pageSize=100",
            headers={"x-goog-api-key": api_key},
            timeout=req_timeout,
        )
    except httpx.HTTPError as exc:
        logger.warning("Gemini model discovery error err=%s", type(exc).__name__)
        return []

    if response.status_code != 200:
        logger.warning(
            "Gemini model discovery status=%s detail=%s",
            response.status_code,
            _extract_error_summary(response, api_key),
        )
        return []

    try:
        data = response.json()
    except ValueError:
        return []

    raw_models = data.get("models")
    if not isinstance(raw_models, list):
        return []

    found: list[str] = []
    for entry in raw_models:
        if not isinstance(entry, dict):
            continue
        methods = entry.get("supportedGenerationMethods")
        if not isinstance(methods, list) or "generateContent" not in methods:
            continue
        raw_name = str(entry.get("name") or "").strip()
        short_name = raw_name.removeprefix("models/")
        lower = short_name.lower()
        if not lower.startswith("gemini-") or "flash" not in lower:
            continue
        if any(tok in lower for tok in _EXCLUDED_DISCOVERY_TOKENS):
            continue
        if short_name in _INVALID_OR_DEPRECATED_MODELS:
            continue
        found.append(short_name)

    found.sort(key=_score_discovered_model)
    deduped = list(dict.fromkeys(found))
    _discovered_models_cache = (time.monotonic(), deduped)
    return [m for m in deduped if m not in already_tried][:3]

AiKeyStatus = Literal["CONFIGURED_AQ", "MISSING", "INVALID_PREFIX"]
AiErrorReason = Literal[
    "MISSING_KEY",
    "INVALID_KEY",
    "AUTH_ERROR",
    "QUOTA_EXCEEDED",
    "TIMEOUT",
    "NETWORK_ERROR",
    "MODEL_NOT_FOUND",
    "EMPTY_RESPONSE",
    "UNKNOWN",
]

_RESPONSE_SCHEMA: dict[str, object] = {
    "type": "OBJECT",
    "properties": {
        "reply": {
            "type": "STRING",
            "description": (
                "Câu trả lời tiếng Việt tự nhiên, thân thiện như sinh viên LHU (2-6 câu), "
                "trả lời đúng câu hỏi dựa trên thông tin toàn website; dùng dấu chấm phân cách "
                "tiền VNĐ (VD: 28.000đ) và không dùng ký tự markdown **."
            ),
        },
        "selected_product_ids": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
            "description": (
                "Tối đa 3 product_id CHÍNH XÁC lấy từ DANH MỤC SẢN PHẨM THẬT được cung cấp; "
                "để mảng rỗng [] nếu khách chỉ chào hỏi, hỏi thông tin/chính sách/cẩm nang "
                "hoặc không cần gợi ý món cụ thể."
            ),
        },
    },
    "required": ["reply", "selected_product_ids"],
}

_VISION_MENU_SCHEMA: dict[str, object] = {
    "type": "OBJECT",
    "properties": {
        "dishes": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "name": {
                        "type": "STRING",
                        "description": "Tên món ăn tiếng Việt ngắn gọn, rõ nghĩa (2-8 từ).",
                    },
                    "confidence": {
                        "type": "STRING",
                        "enum": ["HIGH", "MEDIUM", "LOW"],
                    },
                },
                "required": ["name", "confidence"],
            },
        }
    },
    "required": ["dishes"],
}


@dataclass(frozen=True, slots=True)
class SiteKnowledgeSnapshot:
    """Ảnh chụp tri thức sống toàn bộ website đọc trực tiếp từ PostgreSQL."""

    catalog: list[AiSuggestedItem] = field(default_factory=list)
    catalog_details: list[dict[str, str]] = field(default_factory=list)
    categories: list[dict[str, str]] = field(default_factory=list)
    vendors: list[dict[str, str]] = field(default_factory=list)
    campuses: list[dict[str, str]] = field(default_factory=list)
    stations: list[dict[str, str]] = field(default_factory=list)
    slots: list[dict[str, str]] = field(default_factory=list)
    promotions: list[dict[str, str]] = field(default_factory=list)
    blog_posts: list[dict[str, str]] = field(default_factory=list)


@dataclass(frozen=True, slots=True)
class GeminiChatResult:
    reply: str
    selected_product_ids: list[str]
    model_used: str


@dataclass(frozen=True, slots=True)
class GeminiChatOutcome:
    result: GeminiChatResult | None
    error_reason: AiErrorReason | None = None
    error_detail: str | None = None


@dataclass(frozen=True, slots=True)
class VisionDetectedDish:
    name: str
    confidence: AiConfidenceLevel


@dataclass(frozen=True, slots=True)
class GeminiVisionOutcome:
    dishes: list[VisionDetectedDish]
    model_used: str | None = None
    error_reason: AiErrorReason | None = None
    error_detail: str | None = None


@dataclass(frozen=True, slots=True)
class GeminiConnectionTestResult:
    ok: bool
    key_status: AiKeyStatus
    model_used: str | None
    latency_ms: int | None
    detail: str


def _format_vnd(amount: int) -> str:
    return f"{amount:,}".replace(",", ".") + "đ"


def _clean_api_key(raw_key: str) -> str:
    return raw_key.strip().strip('"').strip("'")


def _mask_key(cleaned: str) -> str:
    if len(cleaned) <= 8:
        return "****"
    prefix = "AQ." if cleaned.startswith("AQ.") else cleaned[:4]
    return f"{prefix}****{cleaned[-4:]}"


def inspect_google_aq_key(raw_key: str) -> tuple[AiKeyStatus, str | None]:
    """Kiểm tra khóa Google Gemini: chấp nhận CẢ `AIza...` (AI Studio) lẫn `AQ.` (Auth Key)."""
    cleaned = _clean_api_key(raw_key)
    if not cleaned:
        return "MISSING", None
    if (cleaned.startswith("AIza") or cleaned.startswith("AQ.")) and len(cleaned) >= 20:
        return "CONFIGURED_AQ", _mask_key(cleaned)
    return "INVALID_PREFIX", f"{cleaned[:4]}****"


def resolve_candidate_models(configured_model: str) -> list[str]:
    """Ưu tiên `GEMINI_MODEL` từ `.env`, kèm fallback 3.x đang sống và bỏ qua model cooldown."""
    env_override = os.environ.get("GEMINI_MODEL", "").strip()
    preferred = (env_override or configured_model or "").strip()
    if preferred.startswith("models/"):
        preferred = preferred[len("models/") :]

    candidates: list[str] = []
    if preferred and (preferred not in _INVALID_OR_DEPRECATED_MODELS or bool(env_override)):
        candidates.append(preferred)

    for fallback_model in _FALLBACK_MODELS:
        if fallback_model not in candidates:
            candidates.append(fallback_model)

    if not candidates:
        candidates.append(_DEFAULT_MODEL)
    return _prioritize_models(candidates)


def _build_request_body(
    *,
    system_instruction: str,
    contents: list[dict[str, object]],
    structured: bool,
) -> dict[str, object]:
    """Tạo payload chuẩn cho Google Gemini Developer API v1beta."""
    gen_config: dict[str, object] = {
        "temperature": 0.45,
        "maxOutputTokens": 1024,
    }
    if structured:
        gen_config["responseMimeType"] = "application/json"
        gen_config["responseSchema"] = _RESPONSE_SCHEMA

    return {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": gen_config,
    }


def _extract_error_summary(response: httpx.Response, api_key: str) -> str:
    """Trích thông điệp lỗi ngắn gọn cho log/Admin, tuyệt đối che sạch API key."""
    try:
        err = response.json().get("error")
        if isinstance(err, dict):
            status = str(err.get("status") or "")
            msg = str(err.get("message") or "")
            summary = f"{status}: {msg}".strip(": ")
        else:
            summary = response.text[:180]
    except ValueError:
        summary = response.text[:180]
    if api_key:
        summary = summary.replace(api_key, "***")
    return summary[:220]


def _friendly_error_message(reason: AiErrorReason | None) -> str:
    if reason == "MISSING_KEY":
        return "Trợ lý AI chưa được cấu hình khóa API trên máy chủ."
    if reason == "INVALID_KEY":
        return "Khóa API Trợ lý AI chưa đúng định dạng (cần bắt đầu bằng AIza hoặc AQ.)."
    if reason == "AUTH_ERROR":
        return "Khóa API Trợ lý AI không hợp lệ hoặc đã bị thu hồi quyền truy cập."
    if reason == "QUOTA_EXCEEDED":
        return "Trợ lý AI đang vượt hạn mức gọi từ Google. Vui lòng thử lại sau ít phút."
    if reason == "TIMEOUT":
        return "Trợ lý AI phản hồi chậm quá 15 giây nên đã tự ngắt. Bạn thử hỏi lại nhé!"
    if reason == "NETWORK_ERROR":
        return "Không kết nối được tới máy chủ AI. Vui lòng thử lại sau vài giây."
    if reason == "MODEL_NOT_FOUND":
        return "Mô hình AI cấu hình hiện không khả dụng. Vui lòng kiểm tra lại Cấu hình AI."
    return "Trợ lý AI tạm bận nên chưa trả lời kịp. Bạn thử gửi lại sau vài giây nhé!"


def _build_remaining_timeout(
    deadline: float,
    *,
    max_attempt_seconds: float = _PER_ATTEMPT_TIMEOUT_SECONDS,
) -> httpx.Timeout | None:
    remaining = deadline - time.monotonic()
    if remaining <= 0.4:
        return None
    read_timeout = min(max_attempt_seconds, _HARD_TIMEOUT_SECONDS, remaining)
    connect_timeout = min(_CONNECT_TIMEOUT_SECONDS, remaining)
    return httpx.Timeout(timeout=read_timeout, connect=connect_timeout)


def _build_system_instruction(
    *,
    knowledge: SiteKnowledgeSnapshot,
    budget_vnd: int | None,
    need_tag: str | None,
) -> str:
    if knowledge.catalog_details:
        catalog_lines = "\n".join(
            f"- id={item['product_id']} | tên={item['name']} | giá={item['price_fmt']} "
            f"| nguồn={item['source_type']} | ngành={item['category']} | quán/shop={item['vendor']}"
            + (f" | mô tả={item['description']}" if item.get("description") else "")
            + (f" | nhãn={item['tags']}" if item.get("tags") else "")
            for item in knowledge.catalog_details
        )
    elif knowledge.catalog:
        catalog_lines = "\n".join(
            f"- id={item.product_id} | tên={item.name} "
            f"| giá={_format_vnd(item.base_price)} | nguồn={item.source_type}"
            for item in knowledge.catalog
        )
    else:
        catalog_lines = (
            "(Kho/thực đơn trên DB hiện đang cập nhật món mới cho đợt này; "
            "tuyệt đối không bịa mã product_id hay giá bán cụ thể.)"
        )

    if knowledge.categories:
        category_lines = ", ".join(
            f"{c['name']} (/danh-muc/{c['slug']})" for c in knowledge.categories
        )
    else:
        category_lines = "Đồ ăn, Nước uống, Đồ ăn vặt, Học tập & Phòng thi"

    if knowledge.vendors:
        vendor_lines = "\n".join(
            f"- {v['name']} ({v['vendor_type']}, trạng thái: {v['vendor_status']}"
            + (f", trang: /quan/{v['slug']}" if v.get("slug") else "")
            + ")"
            for v in knowledge.vendors[:20]
        )
    else:
        vendor_lines = "(Danh sách quán đối tác & Shop Sinh viên đang cập nhật.)"

    if knowledge.campuses:
        campus_lines = ", ".join(
            f"CS {c['code']} - {c['name']} ({c['status']}, /co-so/{c['code']})"
            for c in knowledge.campuses
        )
    else:
        campus_lines = (
            "9 địa điểm ĐH Lạc Hồng: Cơ sở 1, 2, 3 (Bửu Long), 4, 5, 6, "
            "Cơ sở Dược (D), Ký túc xá (K), Trung tâm GDTC (T)"
        )

    if knowledge.stations:
        station_lines = "; ".join(
            f"{st['name']} (CS {st['campus_code']}, trạng thái: {st['status']}, "
            f"ngăn {st['compartments']})"
            for st in knowledge.stations[:12]
        )
    else:
        station_lines = "Trạm Ngăn A–F tại các cơ sở LHU đang hoạt động."

    if knowledge.slots:
        slot_lines = "\n".join(
            f"- {s['label']}: khóa đơn {s['order_cutoff_at']}, nhận hàng {s['pickup_window']}"
            for s in knowledge.slots[:6]
        )
    else:
        slot_lines = (
            "- Đợt Trưa tiêu chuẩn: khóa đơn 11:30, nhận tại Trạm Ngăn A–F lúc 12:00–12:30."
        )

    if knowledge.promotions:
        promo_lines = "\n".join(
            f"- Mã {p['code']}: {p['title']} ({p['discount_desc']}, "
            f"đơn tối thiểu {p['min_order_fmt']})"
            for p in knowledge.promotions[:10]
        )
    else:
        promo_lines = (
            "(Hiện chưa có mã giảm giá mới được mở, khách có thể kiểm tra tại trang /checkout.)"
        )

    if knowledge.blog_posts:
        blog_lines = "\n".join(
            f"- {p['title']} (/blog/{p['slug']}) — {p.get('excerpt', '')}"
            for p in knowledge.blog_posts[:20]
        )
    else:
        blog_lines = "(Chuyên mục Cẩm nang sinh viên LHU tại /blog)"

    extra_hints: list[str] = []
    if budget_vnd is not None:
        extra_hints.append(f"Ngân sách khách đang lọc: tối đa {_format_vnd(budget_vnd)}.")
    if need_tag:
        extra_hints.append(f"Nhu cầu nhanh khách chọn: {need_tag}.")
    hint_block = "\n".join(extra_hints) if extra_hints else "(Khách đang hỏi tự do.)"

    return (
        "Bạn là Trợ lý AI chính thức của LHU Mini Mart — sàn thương mại điện tử đa ngành "
        "nội bộ phục vụ sinh viên, giảng viên và nhân viên Đại học Lạc Hồng "
        "(Biên Hòa, Đồng Nai).\n\n"
        "BẢN ĐỒ TOÀN BỘ WEBSITE & CHỨC NĂNG LHU MINI MART:\n"
        "- Trang chủ (/): Duyệt thực đơn 4 ngành hàng, chọn Trạm nhận hàng theo 9 cơ sở, "
        "lọc mức giá (Dưới 20k, 20k–35k, Cuối tháng), lối tắt Combo Phòng thi & "
        "Đặt lại đơn quen, tìm kiếm nhanh Ctrl+K.\n"
        "- Nguồn hàng thật trên 1 giỏ hàng:\n"
        "  1. Kho bán lẻ LHU (LHU_RETAIL): Nước uống ướp lạnh, đồ ăn vặt, "
        "bút bi/bút chì 2B/giấy thi, áo mưa gấp gọn, tiện ích hằng ngày.\n"
        "  2. Quán đối tác quanh trường (PARTNER_FOOD): Cơm trưa, đồ ăn sáng/chiều bán "
        "theo đợt, cam kết GIÁ GỐC 0% đội giá tại quán.\n"
        "  3. Shop Sinh viên LHU (STUDENT_SHOP) tại /ban-hang khi được bật.\n"
        "- Quy tắc phí ship & nhận hàng (/chinh-sach-giao-hang, /orders):\n"
        "  + Giao theo đợt tới Trạm Ngăn A–F: 3.000đ đơn đầu; +2.000đ mỗi đơn thêm cùng "
        "nguồn; +3.000đ mỗi đơn thêm khác nguồn trong cùng lượt nhận.\n"
        "  + Nhận hàng gọn qua thẻ Boarding Pass có mã vé 4 ký tự (VD: B482 -> Ngăn B) "
        "+ mã QR.\n"
        "  + Privacy-by-Design (Luật Bảo vệ DLCN 91/2025/QH15): Tem dán túi chỉ ghi Cơ "
        "sở, Phòng, Mã đơn ngắn, Số kiện — TUYỆT ĐỐI không in MSSV, họ tên đầy đủ hay SĐT.\n"
        "- Thanh toán (/checkout): Chuyển khoản VietQR 24/7 tự động xác nhận (giữ suất "
        "10 phút) hoặc Tiền mặt tại trạm (COD). Đăng nhập tại /auth.\n"
        "- Các trang thông tin khác: Bản đồ 9 cơ sở (/map), Cẩm nang sinh viên (/blog), "
        "Hướng dẫn mua hàng (/huong-dan-mua-hang), Chính sách giao hàng "
        "(/chinh-sach-giao-hang), Chính sách bảo mật (/chinh-sach-bao-mat), "
        "Giới thiệu (/gioi-thieu), Liên hệ (/lien-he).\n\n"
        f"NGÀNH HÀNG ĐANG CÓ:\n{category_lines}\n\n"
        f"ĐỊA BÀN 9 CƠ SỞ LHU:\n{campus_lines}\n\n"
        f"TRẠM NHẬN HÀNG NGĂN A–F:\n{station_lines}\n\n"
        f"KHUNG GIỜ ĐỢT GIAO:\n{slot_lines}\n\n"
        f"QUÁN ĐỐI TÁC & SHOP:\n{vendor_lines}\n\n"
        f"MÃ GIẢM GIÁ ĐANG HOẠT ĐỘNG:\n{promo_lines}\n\n"
        f"BÀI VIẾT CẨM NANG SINH VIÊN (/blog):\n{blog_lines}\n\n"
        f"DANH MỤC SẢN PHẨM THẬT ĐANG MỞ BÁN TRÊN HỆ THỐNG:\n{catalog_lines}\n\n"
        f"NGỮ CẢNH PHÁT SINH:\n{hint_block}\n\n"
        "QUY TẮC TRẢ LỜI BẮT BUỘC:\n"
        "1. Đọc kỹ lịch sử chat để hiểu câu hỏi nối tiếp; trả lời tự nhiên, thân thiện.\n"
        "2. CHỐNG BỊA ĐẶT: Chỉ chọn tối đa 3 UUID có thật từ 'DANH MỤC SẢN PHẨM THẬT' đưa vào "
        "`selected_product_ids`. Nếu danh mục trống hoặc chưa có món hợp ý, nói tự nhiên.\n"
        "3. PHONG CÁCH: Tiếng Việt gần gũi (2–6 câu), không dùng dấu ** markdown, "
        "luôn viết giá dạng 28.000đ.\n"
        "4. BẢO MẬT: Không tự ý đặt đơn, hủy đơn hay cam kết đổi giá thay khách."
    )


def _extract_raw_text(data: dict[str, object]) -> str | None:
    candidates = data.get("candidates")
    if not isinstance(candidates, list) or not candidates:
        return None
    first = candidates[0]
    if not isinstance(first, dict):
        return None
    content = first.get("content")
    if not isinstance(content, dict):
        return None
    parts = content.get("parts")
    if not isinstance(parts, list) or not parts:
        return None

    raw_text = "".join(
        str(part.get("text", ""))
        for part in parts
        if isinstance(part, dict) and not part.get("thought")
    ).strip()
    return raw_text or None


def _strip_json_fence(raw_text: str) -> str:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`").strip()
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
    return cleaned


def _extract_json_payload(data: dict[str, object]) -> tuple[str, list[str]] | None:
    raw_text = _extract_raw_text(data)
    if not raw_text:
        return None

    cleaned = _strip_json_fence(raw_text)
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        return raw_text[:800], []

    if not isinstance(parsed, dict):
        return raw_text[:800], []

    reply = str(parsed.get("reply") or "").strip()
    if not reply:
        return None
    raw_ids = parsed.get("selected_product_ids")
    selected_ids = (
        [str(pid).strip() for pid in raw_ids if isinstance(pid, str) and pid.strip()][:3]
        if isinstance(raw_ids, list)
        else []
    )
    return reply, selected_ids


def _extract_vision_dishes(data: dict[str, object]) -> list[VisionDetectedDish]:
    raw_text = _extract_raw_text(data)
    if not raw_text:
        return []
    cleaned = _strip_json_fence(raw_text)
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        return []

    raw_list = parsed.get("dishes") if isinstance(parsed, dict) else parsed
    if not isinstance(raw_list, list):
        return []

    dishes: list[VisionDetectedDish] = []
    for entry in raw_list[:6]:
        if isinstance(entry, str):
            name = entry.strip()[:120]
            if len(name) >= 2:
                dishes.append(VisionDetectedDish(name=name, confidence="MEDIUM"))
            continue
        if not isinstance(entry, dict):
            continue
        name = str(entry.get("name") or "").strip()[:120]
        if len(name) < 2:
            continue
        raw_conf = str(entry.get("confidence") or "MEDIUM").upper()
        conf: AiConfidenceLevel = (
            raw_conf if raw_conf in ("HIGH", "MEDIUM", "LOW") else "MEDIUM"  # type: ignore[assignment]
        )
        dishes.append(VisionDetectedDish(name=name, confidence=conf))
    return dishes


async def call_gemini_customer_assistant_with_outcome(
    *,
    settings: Settings,
    message: str,
    history: list[AiChatHistoryTurn],
    knowledge: SiteKnowledgeSnapshot,
    budget_vnd: int | None = None,
    need_tag: str | None = None,
) -> GeminiChatOutcome:
    """Gọi Gemini API (timeout cứng 15s tổng) và trả kèm mã lỗi chi tiết nếu thất bại."""
    api_key = _clean_api_key(settings.GEMINI_API_KEY)
    key_status, _ = inspect_google_aq_key(api_key)
    if key_status == "MISSING":
        return GeminiChatOutcome(
            result=None,
            error_reason="MISSING_KEY",
            error_detail=_friendly_error_message("MISSING_KEY"),
        )
    if key_status == "INVALID_PREFIX":
        logger.warning("GEMINI_API_KEY khong dung dinh dang AIza... hoac AQ.; bo qua goi Gemini.")
        return GeminiChatOutcome(
            result=None,
            error_reason="INVALID_KEY",
            error_detail=_friendly_error_message("INVALID_KEY"),
        )

    system_instruction = _build_system_instruction(
        knowledge=knowledge,
        budget_vnd=budget_vnd,
        need_tag=need_tag,
    )

    contents: list[dict[str, object]] = []
    for turn in history[-8:]:
        gemini_role = "user" if turn.role == "user" else "model"
        contents.append({"role": gemini_role, "parts": [{"text": turn.text}]})
    contents.append({"role": "user", "parts": [{"text": message}]})

    models_to_try = resolve_candidate_models(settings.GEMINI_MODEL)
    tried_models: set[str] = set()
    discovered_attempted = False
    deadline = time.monotonic() + _HARD_TIMEOUT_SECONDS
    last_reason: AiErrorReason = "UNKNOWN"

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(timeout=_HARD_TIMEOUT_SECONDS, connect=_CONNECT_TIMEOUT_SECONDS)
    ) as client:
        queue = list(models_to_try)
        while queue or not discovered_attempted:
            if not queue:
                discovered_attempted = True
                if last_reason != "MODEL_NOT_FOUND":
                    break
                extra = await _discover_live_flash_models(client, api_key, deadline, tried_models)
                if not extra:
                    break
                queue.extend(extra)

            model_name = queue.pop(0)
            if model_name in tried_models:
                continue
            tried_models.add(model_name)
            url = f"{_GENAI_DEV_BASE}/{model_name}:generateContent"
            for structured in (True, False):
                req_timeout = _build_remaining_timeout(deadline)
                if req_timeout is None:
                    return GeminiChatOutcome(
                        result=None,
                        error_reason="TIMEOUT",
                        error_detail=_friendly_error_message("TIMEOUT"),
                    )

                body = _build_request_body(
                    system_instruction=system_instruction,
                    contents=contents,
                    structured=structured,
                )
                try:
                    response = await client.post(
                        url,
                        headers={
                            "x-goog-api-key": api_key,
                            "Content-Type": "application/json",
                        },
                        json=body,
                        timeout=req_timeout,
                    )
                except httpx.TimeoutException:
                    logger.warning("Gemini timeout model=%s; failing over", model_name)
                    _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                    last_reason = "TIMEOUT"
                    if (deadline - time.monotonic()) < 1.5:
                        return GeminiChatOutcome(
                            result=None,
                            error_reason="TIMEOUT",
                            error_detail=_friendly_error_message("TIMEOUT"),
                        )
                    break
                except httpx.HTTPError as exc:
                    logger.warning(
                        "Gemini network error model=%s err=%s",
                        model_name,
                        type(exc).__name__,
                    )
                    _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                    last_reason = "NETWORK_ERROR"
                    break

                if response.status_code == 400 and structured:
                    logger.warning(
                        "Gemini 400 structured model=%s detail=%s; retrying plain",
                        model_name,
                        _extract_error_summary(response, api_key),
                    )
                    continue

                if response.status_code == 404:
                    logger.warning(
                        "Gemini 404 model=%s detail=%s; cooling down & trying next model",
                        model_name,
                        _extract_error_summary(response, api_key),
                    )
                    _mark_model_cooldown(model_name, _NOT_FOUND_COOLDOWN_SECONDS)
                    last_reason = "MODEL_NOT_FOUND"
                    break

                if response.status_code == 429:
                    logger.warning(
                        "Gemini 429 model=%s detail=%s; cooling down & trying next model",
                        model_name,
                        _extract_error_summary(response, api_key),
                    )
                    _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                    last_reason = "QUOTA_EXCEEDED"
                    break

                if response.status_code in (500, 502, 503, 504):
                    logger.warning(
                        "Gemini %s model=%s detail=%s; cooling down & trying next model",
                        response.status_code,
                        model_name,
                        _extract_error_summary(response, api_key),
                    )
                    _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                    last_reason = "UNKNOWN"
                    break

                if response.status_code in (401, 403):
                    logger.warning(
                        "Gemini auth error %s detail=%s",
                        response.status_code,
                        _extract_error_summary(response, api_key),
                    )
                    return GeminiChatOutcome(
                        result=None,
                        error_reason="AUTH_ERROR",
                        error_detail=_friendly_error_message("AUTH_ERROR"),
                    )

                if response.status_code != 200:
                    logger.warning(
                        "Gemini non-200 model=%s status=%s detail=%s",
                        model_name,
                        response.status_code,
                        _extract_error_summary(response, api_key),
                    )
                    last_reason = "UNKNOWN"
                    break

                try:
                    payload = response.json()
                except ValueError:
                    last_reason = "EMPTY_RESPONSE"
                    continue

                extracted = _extract_json_payload(payload)
                if extracted is None:
                    logger.warning(
                        "Gemini 200 empty output model=%s structured=%s",
                        model_name,
                        structured,
                    )
                    last_reason = "EMPTY_RESPONSE"
                    continue

                _mark_model_healthy(model_name)
                reply_text, selected_ids = extracted
                return GeminiChatOutcome(
                    result=GeminiChatResult(
                        reply=reply_text,
                        selected_product_ids=selected_ids,
                        model_used=model_name,
                    )
                )

    return GeminiChatOutcome(
        result=None,
        error_reason=last_reason,
        error_detail=_friendly_error_message(last_reason),
    )


async def call_gemini_customer_assistant(
    *,
    settings: Settings,
    message: str,
    history: list[AiChatHistoryTurn],
    knowledge: SiteKnowledgeSnapshot,
    budget_vnd: int | None = None,
    need_tag: str | None = None,
) -> GeminiChatResult | None:
    """Wrapper tương thích ngược trả `GeminiChatResult | None`."""
    outcome = await call_gemini_customer_assistant_with_outcome(
        settings=settings,
        message=message,
        history=history,
        knowledge=knowledge,
        budget_vnd=budget_vnd,
        need_tag=need_tag,
    )
    return outcome.result


async def call_gemini_vision_extract_dishes(
    *,
    settings: Settings,
    image_bytes: bytes,
    mime_type: str,
) -> GeminiVisionOutcome:
    """Gọi Gemini Vision (timeout cứng 15s) tách tên món ăn từ ảnh chụp khay/menu."""
    api_key = _clean_api_key(settings.GEMINI_API_KEY)
    key_status, _ = inspect_google_aq_key(api_key)
    if key_status == "MISSING":
        return GeminiVisionOutcome(
            dishes=[],
            error_reason="MISSING_KEY",
            error_detail="Chưa cấu hình GEMINI_API_KEY trên máy chủ.",
        )
    if key_status == "INVALID_PREFIX":
        return GeminiVisionOutcome(
            dishes=[],
            error_reason="INVALID_KEY",
            error_detail="GEMINI_API_KEY chưa đúng định dạng (AIza... hoặc AQ.).",
        )
    if not image_bytes:
        return GeminiVisionOutcome(
            dishes=[],
            error_reason="EMPTY_RESPONSE",
            error_detail="Không có dữ liệu ảnh để phân tích.",
        )

    safe_mime = mime_type.strip().lower()
    if safe_mime not in ("image/jpeg", "image/jpg", "image/png", "image/webp"):
        safe_mime = "image/jpeg"
    if safe_mime == "image/jpg":
        safe_mime = "image/jpeg"

    encoded = base64.b64encode(image_bytes).decode("ascii")
    prompt = (
        "Hãy nhìn ảnh món ăn hoặc thực đơn quán cơm/đồ uống sinh viên Việt Nam này. "
        "Liệt kê tối đa 6 tên món ăn/thức uống bạn nhận diện rõ bằng tiếng Việt ngắn gọn "
        "(không ghi giá tiền, không ghi tên file). "
        "Nếu là 1 món thì trả đúng 1 phần tử. Nếu ảnh mờ không nhìn rõ, trả mảng rỗng []. "
        "Đánh giá confidence là HIGH nếu rất rõ chữ/món, MEDIUM nếu khá rõ, LOW nếu phỏng đoán."
    )

    body: dict[str, object] = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": prompt},
                    {"inlineData": {"mimeType": safe_mime, "data": encoded}},
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 512,
            "responseMimeType": "application/json",
            "responseSchema": _VISION_MENU_SCHEMA,
        },
    }

    models_to_try = resolve_candidate_models(settings.GEMINI_MODEL)
    tried_models: set[str] = set()
    discovered_attempted = False
    deadline = time.monotonic() + _HARD_TIMEOUT_SECONDS
    last_reason: AiErrorReason = "UNKNOWN"

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(timeout=_HARD_TIMEOUT_SECONDS, connect=_CONNECT_TIMEOUT_SECONDS)
    ) as client:
        queue = list(models_to_try)
        while queue or not discovered_attempted:
            if not queue:
                discovered_attempted = True
                if last_reason != "MODEL_NOT_FOUND":
                    break
                extra = await _discover_live_flash_models(client, api_key, deadline, tried_models)
                if not extra:
                    break
                queue.extend(extra)

            model_name = queue.pop(0)
            if model_name in tried_models:
                continue
            tried_models.add(model_name)
            req_timeout = _build_remaining_timeout(deadline)
            if req_timeout is None:
                return GeminiVisionOutcome(
                    dishes=[],
                    error_reason="TIMEOUT",
                    error_detail="Hết thời gian chờ AI đọc ảnh (15 giây).",
                )
            url = f"{_GENAI_DEV_BASE}/{model_name}:generateContent"
            try:
                response = await client.post(
                    url,
                    headers={
                        "x-goog-api-key": api_key,
                        "Content-Type": "application/json",
                    },
                    json=body,
                    timeout=req_timeout,
                )
            except httpx.TimeoutException:
                _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                last_reason = "TIMEOUT"
                if (deadline - time.monotonic()) < 1.5:
                    return GeminiVisionOutcome(
                        dishes=[],
                        error_reason="TIMEOUT",
                        error_detail="AI đọc ảnh quá 15 giây nên đã tự dừng để chủ quán nhập tay.",
                    )
                continue
            except httpx.HTTPError as exc:
                logger.warning("Gemini Vision network error err=%s", type(exc).__name__)
                _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                last_reason = "NETWORK_ERROR"
                continue

            if response.status_code == 200:
                try:
                    payload = response.json()
                except ValueError:
                    last_reason = "EMPTY_RESPONSE"
                    continue
                _mark_model_healthy(model_name)
                dishes = _extract_vision_dishes(payload)
                return GeminiVisionOutcome(dishes=dishes, model_used=model_name)

            if response.status_code in (401, 403):
                return GeminiVisionOutcome(
                    dishes=[],
                    error_reason="AUTH_ERROR",
                    error_detail="Khóa API AI bị từ chối quyền truy cập Vision.",
                )
            if response.status_code == 404:
                _mark_model_cooldown(model_name, _NOT_FOUND_COOLDOWN_SECONDS)
                last_reason = "MODEL_NOT_FOUND"
                continue
            if response.status_code == 429:
                _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                last_reason = "QUOTA_EXCEEDED"
                continue
            if response.status_code in (500, 502, 503, 504):
                _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                last_reason = "UNKNOWN"
                continue
            logger.warning(
                "Gemini Vision status=%s model=%s detail=%s",
                response.status_code,
                model_name,
                _extract_error_summary(response, api_key),
            )
            last_reason = "UNKNOWN"

    return GeminiVisionOutcome(
        dishes=[],
        error_reason=last_reason,
        error_detail=_friendly_error_message(last_reason),
    )


async def test_gemini_aq_connection(settings: Settings) -> GeminiConnectionTestResult:
    """Kiểm tra trực tiếp kết nối Google Gemini API (hỗ trợ cả `AIza...` và `AQ.`), không lộ key."""
    api_key = _clean_api_key(settings.GEMINI_API_KEY)
    key_status, _ = inspect_google_aq_key(api_key)
    if key_status == "MISSING":
        return GeminiConnectionTestResult(
            ok=False,
            key_status=key_status,
            model_used=None,
            latency_ms=None,
            detail="Chưa cấu hình GEMINI_API_KEY trên máy chủ API.",
        )
    if key_status == "INVALID_PREFIX":
        return GeminiConnectionTestResult(
            ok=False,
            key_status=key_status,
            model_used=None,
            latency_ms=None,
            detail=(
                "GEMINI_API_KEY không hợp lệ: Google AI Studio yêu cầu khóa bắt đầu bằng "
                "'AIza...' hoặc 'AQ.' (tối thiểu 20 ký tự)."
            ),
        )

    key_kind = "AQ." if api_key.startswith("AQ.") else "AIza"
    models_to_try = resolve_candidate_models(settings.GEMINI_MODEL)
    tried_models: set[str] = set()
    discovered_attempted = False
    deadline = time.monotonic() + _HARD_TIMEOUT_SECONDS
    last_error = "Không nhận được phản hồi từ Google Gemini API."
    last_model: str | None = models_to_try[0] if models_to_try else None
    saw_not_found = False

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(timeout=_HARD_TIMEOUT_SECONDS, connect=_CONNECT_TIMEOUT_SECONDS)
    ) as client:
        queue = list(models_to_try)
        while queue or not discovered_attempted:
            if not queue:
                discovered_attempted = True
                if not saw_not_found:
                    break
                extra = await _discover_live_flash_models(client, api_key, deadline, tried_models)
                if not extra:
                    break
                queue.extend(extra)

            model_name = queue.pop(0)
            if model_name in tried_models:
                continue
            tried_models.add(model_name)
            req_timeout = _build_remaining_timeout(deadline)
            if req_timeout is None:
                last_error = "Hết thời gian chờ kết nối Google Gemini API (15 giây)."
                break
            last_model = model_name
            url = f"{_GENAI_DEV_BASE}/{model_name}:generateContent"
            started = time.perf_counter()
            try:
                response = await client.post(
                    url,
                    headers={
                        "x-goog-api-key": api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "contents": [
                            {
                                "role": "user",
                                "parts": [
                                    {
                                        "text": (
                                            "Trả lời đúng 1 câu ngắn xác nhận "
                                            "LHU Mini Mart AI sẵn sàng."
                                        )
                                    }
                                ],
                            }
                        ],
                        "generationConfig": {"temperature": 0.1, "maxOutputTokens": 64},
                    },
                    timeout=req_timeout,
                )
            except httpx.TimeoutException:
                _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                last_error = f"Quá thời gian phản hồi (>15 giây) khi gọi {model_name}."
                if (deadline - time.monotonic()) < 1.5:
                    break
                continue
            except httpx.HTTPError as exc:
                _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
                last_error = f"Lỗi kết nối mạng tới Google API ({type(exc).__name__})."
                continue

            latency_ms = int((time.perf_counter() - started) * 1000)
            if response.status_code == 200:
                _mark_model_healthy(model_name)
                return GeminiConnectionTestResult(
                    ok=True,
                    key_status=key_status,
                    model_used=model_name,
                    latency_ms=latency_ms,
                    detail=(
                        f"Kết nối thành công tới {model_name} "
                        f"bằng khóa {key_kind} ({latency_ms}ms)."
                    ),
                )
            if response.status_code == 404:
                _mark_model_cooldown(model_name, _NOT_FOUND_COOLDOWN_SECONDS)
                saw_not_found = True
            elif response.status_code in (429, 500, 502, 503, 504):
                _mark_model_cooldown(model_name, _TRANSIENT_COOLDOWN_SECONDS)
            last_error = (
                f"HTTP {response.status_code} ({model_name}): "
                f"{_extract_error_summary(response, api_key)}"
            )
            if response.status_code in (401, 403):
                break

    return GeminiConnectionTestResult(
        ok=False,
        key_status=key_status,
        model_used=last_model,
        latency_ms=None,
        detail=last_error,
    )
