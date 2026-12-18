"""Client gọi Google Gemini Developer API bằng Auth Key chuẩn mới (tiền tố `AQ.`).

Thiết kế cho Trợ lý AI LHU Mini Mart (Production):
- Chỉ sử dụng Google AI Studio Auth Key hợp lệ bắt đầu bằng `AQ.` gửi qua header
  `x-goog-api-key` tới `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`.
  Loại bỏ hoàn toàn nhánh key cũ và endpoint Vertex AI không tương thích.
- Nạp đầy đủ tri thức sống toàn bộ website từ PostgreSQL (sản phẩm, danh mục, quán & Shop SV,
  9 cơ sở & trạm Ngăn A–F, khung giờ đợt giao, mã giảm giá, bài viết Cẩm nang SEO và bản đồ
  mọi trang/chính sách) để AI trả lời tự nhiên mọi câu hỏi của khách hàng.
- Structured JSON + lọc UUID sản phẩm thật chống bịa đặt.
"""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass, field
from typing import Literal

import httpx

from app.core.config import Settings
from app.modules.ai_assistant.schemas import AiChatHistoryTurn, AiSuggestedItem

logger = logging.getLogger("lhu_mini_mart.ai.gemini")

_GENAI_DEV_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
_DEFAULT_MODEL = "gemini-3.5-flash-lite"
_FALLBACK_MODELS = (
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
)
# Các model cũ đã ngừng cấp cho key AQ mới (trả 404) — tự chuyển sang dòng 3.5-flash-lite
_DEPRECATED_MODELS = frozenset({"gemini-2.0-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite"})

AiKeyStatus = Literal["CONFIGURED_AQ", "MISSING", "INVALID_PREFIX"]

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
class GeminiConnectionTestResult:
    ok: bool
    key_status: AiKeyStatus
    model_used: str | None
    latency_ms: int | None
    detail: str


def _format_vnd(amount: int) -> str:
    return f"{amount:,}".replace(",", ".") + "đ"


def inspect_google_aq_key(raw_key: str) -> tuple[AiKeyStatus, str | None]:
    """Kiểm tra tính hợp lệ của Google Auth Key (bắt buộc tiền tố `AQ.`), không lộ secret."""
    cleaned = raw_key.strip().strip('"').strip("'")
    if not cleaned:
        return "MISSING", None
    if cleaned.startswith("AQ.") and len(cleaned) >= 20:
        return "CONFIGURED_AQ", f"AQ.****{cleaned[-4:]}"
    return "INVALID_PREFIX", f"{cleaned[:3]}****"


def resolve_candidate_models(configured_model: str) -> list[str]:
    """Chuẩn hóa danh sách model tương thích key `AQ.`, tự bỏ qua model 2.x đã bị Google gỡ."""
    preferred = configured_model.strip()
    if preferred.startswith("models/"):
        preferred = preferred[len("models/") :]

    candidates: list[str] = []
    if preferred and preferred not in _DEPRECATED_MODELS:
        candidates.append(preferred)
    for fallback_model in _FALLBACK_MODELS:
        if fallback_model not in candidates:
            candidates.append(fallback_model)
    return candidates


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
        "- 3 Nguồn hàng thật trên 1 giỏ hàng:\n"
        "  1. Kho bán lẻ LHU (LHU_RETAIL): Nước uống ướp lạnh, đồ ăn vặt, "
        "bút bi/bút chì 2B/giấy thi, áo mưa gấp gọn, tiện ích hằng ngày.\n"
        "  2. Quán đối tác quanh trường (PARTNER_FOOD): Cơm trưa, đồ ăn sáng/chiều bán "
        "theo đợt, cam kết GIÁ GỐC 0% đội giá tại quán.\n"
        "  3. Shop Sinh viên LHU (STUDENT_SHOP) tại /ban-hang: Sinh viên LHU đăng ký mở "
        "Shop bán đồ handmade, đồ ăn nhà làm, gom order, giáo trình cũ (Admin duyệt hồ "
        "sơ Shop + duyệt từng món trước khi lên sàn). Hỗ trợ 2 cách giao: gửi qua Trạm "
        "Ngăn A–F (3.000đ) hoặc Tự giao sân trường (CAMPUS_MEETUP, 0đ ship, xác nhận 2 "
        "chiều người bán & người mua).\n"
        "- Quy tắc phí ship & nhận hàng (/chinh-sach-giao-hang, /orders):\n"
        "  + Giao theo đợt tới Trạm Ngăn A–F: 3.000đ đơn đầu; +2.000đ mỗi đơn thêm cùng "
        "nguồn; +3.000đ mỗi đơn thêm khác nguồn trong cùng lượt nhận.\n"
        "  + Nhận hàng gọn qua thẻ Boarding Pass có mã vé 4 ký tự (VD: B482 -> Ngăn B) "
        "+ mã QR.\n"
        "  + Nếu quá giờ đóng trạm, mới chuyển sang Phòng dự phòng hợp lệ (không giao "
        "phòng Lab/đang thi).\n"
        "  + Privacy-by-Design (Luật Bảo vệ DLCN 91/2025/QH15): Tem dán túi chỉ ghi Cơ "
        "sở, Phòng, Mã đơn ngắn, Số kiện — TUYỆT ĐỐI không in MSSV, họ tên đầy đủ hay SĐT.\n"
        "- Thanh toán (/checkout): Chuyển khoản VietQR 24/7 tự động xác nhận (giữ suất "
        "10 phút) hoặc Tiền mặt tại trạm (COD). Đăng nhập chốt đơn nhanh qua Google 1 "
        "chạm (@lhu.edu.vn tự xác minh) hoặc tài khoản email tại /auth.\n"
        "- Các trang thông tin khác: Bản đồ 9 cơ sở (/map), Cẩm nang sinh viên (/blog), "
        "Hướng dẫn mua 4 chạm (/huong-dan-mua-hang), Chính sách giao hàng "
        "(/chinh-sach-giao-hang), Chính sách bảo mật (/chinh-sach-bao-mat), "
        "Giới thiệu (/gioi-thieu), Liên hệ Zalo/Facebook (/contact).\n\n"
        f"NGÀNH HÀNG ĐANG CÓ:\n{category_lines}\n\n"
        f"ĐỊA BÀN 9 CƠ SỞ LHU:\n{campus_lines}\n\n"
        f"TRẠM NHẬN HÀNG NGĂN A–F:\n{station_lines}\n\n"
        f"KHUNG GIỜ ĐỢT GIAO:\n{slot_lines}\n\n"
        f"QUÁN ĐỐI TÁC & SHOP SINH VIÊN:\n{vendor_lines}\n\n"
        f"MÃ GIẢM GIÁ ĐANG HOẠT ĐỘNG:\n{promo_lines}\n\n"
        f"BÀI VIẾT CẨM NANG SINH VIÊN (/blog):\n{blog_lines}\n\n"
        f"DANH MỤC SẢN PHẨM THẬT ĐANG MỞ BÁN TRÊN HỆ THỐNG:\n{catalog_lines}\n\n"
        f"NGỮ CẢNH PHÁT SINH:\n{hint_block}\n\n"
        "QUY TẮC TRẢ LỜI BẮT BUỘC:\n"
        "1. HIỂU TOÀN BỘ WEB & HỘI THOẠI NỐI TIẾP: Đọc kỹ lịch sử chat trước đó để hiểu "
        "câu hỏi nối tiếp (như 'tại sao', 'còn món nào khác không', 'đặt sao vậy', 'ship "
        "bao nhiêu'). Trả lời linh hoạt, tự nhiên, tuyệt đối KHÔNG trả lời máy móc lặp "
        "đi lặp lại 1 câu mẫu.\n"
        "2. CHỐNG BỊA ĐẶT SẢN PHẨM: Chỉ chọn tối đa 3 UUID có thật từ 'DANH MỤC SẢN PHẨM "
        "THẬT' đưa vào `selected_product_ids`. Nếu danh mục hiện đang trống hoặc không có "
        "món đúng ý khách (ví dụ trời nắng nóng nhưng đợt này đang cập nhật thực đơn), "
        "hãy giải thích tự nhiên, gợi ý hướng xử lý (chọn lại bộ lọc, xem chuyên mục "
        "/blog hoặc danh mục phù hợp) thay vì báo lỗi cứng.\n"
        "3. PHẠM VI HỖ TRỢ: Chuyên phục vụ mọi thắc mắc về LHU Mini Mart và đời sống ăn "
        "uống/học tập/KTX quanh ĐH Lạc Hồng. Nếu khách nhờ làm bài tập hộ, viết code hay "
        "hỏi chuyện không liên quan, từ chối lịch sự trong 1–2 câu và mời họ hỏi về dịch "
        "vụ trên web.\n"
        "4. PHONG CÁCH: Tiếng Việt gần gũi, rõ ràng, súc tích (2–6 câu), không dùng dấu "
        "** markdown, luôn viết giá dạng 28.000đ. Có thể nhắc đường dẫn trang phù hợp "
        "(VD: /ban-hang, /blog, /map).\n"
        "5. BẢO MẬT: Không tự ý đặt đơn, hủy đơn hay cam kết đổi giá thay khách hàng."
    )


def _extract_json_payload(data: dict[str, object]) -> tuple[str, list[str]] | None:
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
    if not raw_text:
        return None

    cleaned = raw_text
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`").strip()
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()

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


async def call_gemini_customer_assistant(
    *,
    settings: Settings,
    message: str,
    history: list[AiChatHistoryTurn],
    knowledge: SiteKnowledgeSnapshot,
    budget_vnd: int | None = None,
    need_tag: str | None = None,
) -> GeminiChatResult | None:
    """Gọi Gemini Developer API với Auth Key `AQ.` để trả lời tự nhiên hiểu toàn web."""
    api_key = settings.GEMINI_API_KEY.strip().strip('"').strip("'")
    key_status, _ = inspect_google_aq_key(api_key)
    if key_status != "CONFIGURED_AQ":
        if key_status == "INVALID_PREFIX":
            logger.warning(
                "GEMINI_API_KEY khong dung chuan tien to AQ. (Google yeu cau key AQ.); bo qua AI."
            )
        return None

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

    async with httpx.AsyncClient(timeout=20.0) as client:
        for model_name in models_to_try:
            url = f"{_GENAI_DEV_BASE}/{model_name}:generateContent"
            for structured in (True, False):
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
                    )
                except httpx.HTTPError as exc:
                    logger.warning(
                        "Gemini AQ request error model=%s err=%s",
                        model_name,
                        type(exc).__name__,
                    )
                    break

                if response.status_code == 400 and structured:
                    logger.warning(
                        "Gemini AQ 400 structured model=%s detail=%s; retrying plain",
                        model_name,
                        _extract_error_summary(response, api_key),
                    )
                    continue

                if response.status_code in (404, 429, 500, 503):
                    logger.warning(
                        "Gemini AQ %s model=%s detail=%s; trying next model",
                        response.status_code,
                        model_name,
                        _extract_error_summary(response, api_key),
                    )
                    break

                if response.status_code in (401, 403):
                    logger.warning(
                        "Gemini AQ auth error %s detail=%s",
                        response.status_code,
                        _extract_error_summary(response, api_key),
                    )
                    return None

                if response.status_code != 200:
                    logger.warning(
                        "Gemini AQ non-200 model=%s status=%s detail=%s",
                        model_name,
                        response.status_code,
                        _extract_error_summary(response, api_key),
                    )
                    break

                try:
                    payload = response.json()
                except ValueError:
                    continue

                extracted = _extract_json_payload(payload)
                if extracted is None:
                    logger.warning(
                        "Gemini AQ 200 empty output model=%s structured=%s",
                        model_name,
                        structured,
                    )
                    continue

                reply_text, selected_ids = extracted
                return GeminiChatResult(
                    reply=reply_text,
                    selected_product_ids=selected_ids,
                    model_used=model_name,
                )

    return None


async def test_gemini_aq_connection(settings: Settings) -> GeminiConnectionTestResult:
    """Kiểm tra trực tiếp kết nối key `AQ.` từ Admin Dev Console (không lộ secret)."""
    api_key = settings.GEMINI_API_KEY.strip().strip('"').strip("'")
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
                "GEMINI_API_KEY không hợp lệ: Google yêu cầu Auth Key mới bắt đầu bằng 'AQ.' "
                "(không sử dụng key cũ). Vui lòng tạo lại key tại Google AI Studio."
            ),
        )

    models_to_try = resolve_candidate_models(settings.GEMINI_MODEL)
    last_error = "Không nhận được phản hồi từ Google Gemini API."
    async with httpx.AsyncClient(timeout=15.0) as client:
        for model_name in models_to_try:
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
                )
            except httpx.HTTPError as exc:
                last_error = f"Lỗi kết nối mạng tới Google API ({type(exc).__name__})."
                continue

            latency_ms = int((time.perf_counter() - started) * 1000)
            if response.status_code == 200:
                return GeminiConnectionTestResult(
                    ok=True,
                    key_status=key_status,
                    model_used=model_name,
                    latency_ms=latency_ms,
                    detail=f"Kết nối thành công tới {model_name} bằng khóa AQ. ({latency_ms}ms).",
                )
            last_error = f"HTTP {response.status_code}: {_extract_error_summary(response, api_key)}"
            if response.status_code in (401, 403):
                break

    return GeminiConnectionTestResult(
        ok=False,
        key_status=key_status,
        model_used=models_to_try[0] if models_to_try else None,
        latency_ms=None,
        detail=last_error,
    )
