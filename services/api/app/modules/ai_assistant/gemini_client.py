"""Client gọi Google Gemini / Vertex AI Express chuẩn Production cho Trợ lý AI LHU Mini Mart.

- Tự động hỗ trợ cả Vertex AI Express Auth Key (tiền tố `AQ.`) qua `aiplatform.googleapis.com`
  lẫn Gemini Developer API Key (tiền tố `AIza`) qua `generativelanguage.googleapis.com`.
- Nạp đầy đủ tri thức toàn bộ website (các trang chức năng, 9 cơ sở LHU, 20 bài Cẩm nang SEO,
  khung giờ đợt giao & danh mục sản phẩm thật từ Supabase) để trả lời tự nhiên mọi câu hỏi về web.
- Khóa phạm vi tư vấn (chống lạm dụng làm bài tập hộ) & trả JSON có cấu trúc lọc UUID thật.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass

import httpx

from app.core.config import Settings
from app.modules.ai_assistant.schemas import AiChatHistoryTurn, AiSuggestedItem

logger = logging.getLogger("lhu_mini_mart.ai.gemini")

_VERTEX_EXPRESS_V1_BASE = "https://aiplatform.googleapis.com/v1/publishers/google/models"
_VERTEX_EXPRESS_V1BETA1_BASE = (
    "https://aiplatform.googleapis.com/v1beta1/publishers/google/models"
)
_GENAI_DEV_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
_FALLBACK_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite")

_RESPONSE_SCHEMA: dict[str, object] = {
    "type": "OBJECT",
    "properties": {
        "reply": {
            "type": "STRING",
            "description": (
                "Câu trả lời tiếng Việt tự nhiên, thân thiện (2-5 câu), "
                "dùng dấu chấm phân cách tiền VNĐ (VD: 28.000đ)."
            ),
        },
        "selected_product_ids": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
            "description": (
                "Tối đa 3 product_id CHÍNH XÁC lấy từ danh mục sản phẩm thật được cung cấp; "
                "để mảng rỗng nếu câu hỏi là chào hỏi/hỏi thông tin web hoặc danh mục đang trống."
            ),
        },
    },
    "required": ["reply", "selected_product_ids"],
}


@dataclass(frozen=True, slots=True)
class GeminiChatResult:
    reply: str
    selected_product_ids: list[str]
    model_used: str


def _format_vnd(amount: int) -> str:
    return f"{amount:,}".replace(",", ".") + "đ"


def _resolve_endpoints(api_key: str) -> list[tuple[str, str]]:
    """Trả về thứ tự (tên_provider, base_url) ưu tiên đúng với loại key."""
    if api_key.startswith("AQ."):
        return [
            ("vertex_v1", _VERTEX_EXPRESS_V1_BASE),
            ("vertex_v1beta1", _VERTEX_EXPRESS_V1BETA1_BASE),
            ("genai_dev", _GENAI_DEV_BASE),
        ]
    return [
        ("genai_dev", _GENAI_DEV_BASE),
        ("vertex_v1", _VERTEX_EXPRESS_V1_BASE),
        ("vertex_v1beta1", _VERTEX_EXPRESS_V1BETA1_BASE),
    ]


def _build_request_body(
    *,
    system_instruction: str,
    contents: list[dict[str, object]],
    model_name: str,
    structured: bool,
) -> dict[str, object]:
    """Tạo payload chuẩn cho Gemini 2.5/2.0, tắt thinkingBudget để tránh nuốt maxOutputTokens."""
    gen_config: dict[str, object] = {
        "temperature": 0.45,
        "maxOutputTokens": 1024,
    }
    if structured:
        gen_config["responseMimeType"] = "application/json"
        gen_config["responseSchema"] = _RESPONSE_SCHEMA
        if "2.5" in model_name:
            gen_config["thinkingConfig"] = {"thinkingBudget": 0}

    return {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": gen_config,
    }


def _extract_error_summary(response: httpx.Response, api_key: str) -> str:
    """Trích thông điệp lỗi ngắn từ Google để debug Render Logs, tuyệt đối không lộ API key."""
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
    return summary[:200]


def _build_system_instruction(
    *,
    catalog: list[AiSuggestedItem],
    slots: list[dict[str, str]],
    campuses: list[dict[str, str]],
    blog_posts: list[dict[str, str]],
    budget_vnd: int | None,
    need_tag: str | None,
) -> str:
    if catalog:
        catalog_lines = "\n".join(
            f"- id={item.product_id} | tên={item.name} "
            f"| giá={_format_vnd(item.base_price)} | nguồn={item.source_type}"
            for item in catalog
        )
    else:
        catalog_lines = "(Thực đơn trực tiếp trên DB đang cập nhật; không tự bịa mã món.)"

    if slots:
        slot_lines = "\n".join(
            f"- {s['label']}: khóa đơn {s['order_cutoff_at']}, "
            f"nhận tại trạm {s['pickup_window']}"
            for s in slots[:4]
        )
    else:
        slot_lines = (
            "- Đợt Trưa tiêu chuẩn: khóa đơn 11:30, nhận tại Trạm Ngăn A–F lúc 12:00–12:30."
        )

    if campuses:
        campus_lines = ", ".join(f"CS {c['code']} ({c['name']} - {c['status']})" for c in campuses)
    else:
        campus_lines = (
            "9 cơ sở ĐH Lạc Hồng (1, 2, 3 Bửu Long, 4, 5, 6, Cơ sở Dược, KTX LHU, GDTC)"
        )

    if blog_posts:
        blog_lines = "\n".join(
            f"- {p['title']} (/blog/{p['slug']})" for p in blog_posts[:20]
        )
    else:
        blog_lines = "(Chuyên mục Cẩm nang sinh viên LHU tại /blog)"

    extra_hints: list[str] = []
    if budget_vnd is not None:
        extra_hints.append(f"Ngân sách khách đang lọc: tối đa {_format_vnd(budget_vnd)}.")
    if need_tag:
        extra_hints.append(f"Nhu cầu nhanh khách chọn: {need_tag}.")
    hint_block = "\n".join(extra_hints) if extra_hints else "(Không có bộ lọc cứng.)"

    return (
        "Bạn là Trợ lý AI chính thức của LHU Mini Mart — sàn thương mại điện tử nội bộ phục vụ "
        "sinh viên và giảng viên Đại học Lạc Hồng (Biên Hòa, Đồng Nai).\n\n"
        "TOÀN BỘ CẤU TRÚC & TÍNH NĂNG TRÊN WEBSITE LHU MINI MART:\n"
        "- Trang chủ (/): Xem thực đơn 4 ngành hàng (Đồ ăn, Nước uống, Đồ ăn vặt, Học tập & "
        "Phòng thi), chọn Trạm nhận hàng 9 cơ sở, lọc theo Giá (Dưới 20k, 20k–35k, Cuối tháng), "
        "lối tắt Phòng thi & Đặt lại đơn quen, chuyển xem lưới 2 cột hoặc danh sách ngang.\n"
        "- 3 nguồn hàng thật: (1) Kho bán lẻ LHU (nước ướp lạnh, snack, bút bi/bút chì 2B/"
        "giấy thi); (2) Quán đối tác quanh trường (cam kết giá gốc 0% đội giá); "
        "(3) Shop Sinh viên LHU tại mục Bán hàng SV (/ban-hang) — sinh viên tự đăng bán đồ "
        "handmade/giáo trình cũ sau khi Admin duyệt, hỗ trợ tự giao sân trường 0đ ship "
        "(CAMPUS_MEETUP) hoặc gửi giao Trạm Ngăn A–F (3.000đ).\n"
        "- Giao nhận & Đơn hàng (/orders): Phí giao theo đợt chỉ 3.000đ cho đơn đầu; nhận gọn "
        "tại Trạm Ngăn A–F bằng thẻ Boarding Pass có mã vé 4 ký tự (VD: B482). Tem dán túi áp "
        "dụng Privacy-by-Design, tuyệt đối không in MSSV, họ tên đầy đủ hay SĐT.\n"
        "- Thanh toán (/checkout): Hỗ trợ Chuyển khoản VietQR 24/7 (tự động giữ suất 10 phút) "
        "và Tiền mặt tại trạm (COD), áp mã giảm giá sinh viên (LHUFREE, SVLHU5K).\n"
        "- Các trang hữu ích khác: Cẩm nang sinh viên (/blog), Bản đồ 9 cơ sở (/map), "
        "Hướng dẫn mua 4 chạm (/huong-dan-mua-hang), Chính sách giao hàng (/chinh-sach-giao-hang), "
        "Bảo mật (/chinh-sach-bao-mat), Giới thiệu (/gioi-thieu), Liên hệ Zalo/FB (/contact).\n\n"
        f"ĐỊA BÀN CƠ SỞ LHU:\n{campus_lines}\n\n"
        f"KHUNG GIỜ ĐỢT GIAO:\n{slot_lines}\n\n"
        f"CÁC BÀI CẨM NANG ĐANG CÓ TRÊN WEB (/blog):\n{blog_lines}\n\n"
        f"DANH MỤC SẢN PHẨM THẬT ĐANG MỞ BÁN:\n{catalog_lines}\n\n"
        f"NGỮ CẢNH BỔ SUNG:\n{hint_block}\n\n"
        "QUY TẮC BẮT BUỘC (GUARDRAILS):\n"
        "1. HIỂU TOÀN WEB & PHẠM VI: Trả lời tự nhiên khi khách chào hỏi, hỏi 'bạn là ai', "
        "'web mình có gì', hỏi cách đặt hàng, thanh toán, mở Shop Sinh viên, chính sách bảo mật, "
        "cơ sở LHU, bài viết Cẩm nang hay gợi ý món ăn/đồ dùng. Nếu khách nhờ làm bài tập hộ, "
        "viết code, hỏi chính trị/ngoài lề không liên quan LHU Mini Mart thì từ chối lịch sự "
        "trong 1–2 câu và mời họ hỏi về dịch vụ trên web.\n"
        "2. CHỐNG BỊA ĐẶT: Tuyệt đối KHÔNG tự bịa sản phẩm, giá bán hay mã product_id không có "
        "trong 'DANH MỤC SẢN PHẨM THẬT ĐANG MỞ BÁN'. Chỉ đưa vào selected_product_ids những UUID "
        "chính xác từ danh sách đó (tối đa 3 món). Nếu khách hỏi món khi danh mục DB đang cập "
        "nhật, giải thích nhẹ nhàng và giới thiệu các chuyên mục/bài Cẩm nang phù hợp.\n"
        "3. PHONG CÁCH: Tiếng Việt gần gũi như sinh viên LHU, rõ ràng, súc tích (2–5 câu), "
        "không dùng ký hiệu markdown ** hay emoji thừa, luôn viết tiền dạng 28.000đ.\n"
        "4. BẢO MẬT: Không tự ý đặt đơn, hủy đơn hay đổi giá thay khách hàng."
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
        return raw_text[:650], []

    if not isinstance(parsed, dict):
        return raw_text[:650], []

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
    catalog: list[AiSuggestedItem],
    slots: list[dict[str, str]],
    campuses: list[dict[str, str]] | None = None,
    blog_posts: list[dict[str, str]] | None = None,
    budget_vnd: int | None = None,
    need_tag: str | None = None,
) -> GeminiChatResult | None:
    """Gọi Gemini/Vertex Express generateContent; tự thử đúng endpoint theo định dạng key."""
    api_key = settings.GEMINI_API_KEY.strip()
    if not api_key:
        return None

    system_instruction = _build_system_instruction(
        catalog=catalog,
        slots=slots,
        campuses=campuses or [],
        blog_posts=blog_posts or [],
        budget_vnd=budget_vnd,
        need_tag=need_tag,
    )

    contents: list[dict[str, object]] = []
    for turn in history[-6:]:
        gemini_role = "user" if turn.role == "user" else "model"
        contents.append({"role": gemini_role, "parts": [{"text": turn.text}]})
    contents.append({"role": "user", "parts": [{"text": message}]})

    preferred = settings.GEMINI_MODEL.strip() or "gemini-2.5-flash"
    models_to_try: list[str] = [preferred]
    for fallback_model in _FALLBACK_MODELS:
        if fallback_model not in models_to_try:
            models_to_try.append(fallback_model)

    endpoints = _resolve_endpoints(api_key)

    async with httpx.AsyncClient(timeout=18.0) as client:
        for provider_name, base_url in endpoints:
            for model_name in models_to_try:
                url = f"{base_url}/{model_name}:generateContent"
                endpoint_rejected = False
                for structured in (True, False):
                    body = _build_request_body(
                        system_instruction=system_instruction,
                        contents=contents,
                        model_name=model_name,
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
                            "AI request error provider=%s model=%s err=%s",
                            provider_name,
                            model_name,
                            type(exc).__name__,
                        )
                        endpoint_rejected = True
                        break

                    if response.status_code == 400 and structured:
                        logger.warning(
                            "AI 400 structured provider=%s model=%s detail=%s; retrying plain",
                            provider_name,
                            model_name,
                            _extract_error_summary(response, api_key),
                        )
                        continue

                    if response.status_code in (404, 429):
                        logger.warning(
                            "AI %s provider=%s model=%s detail=%s; trying next model",
                            response.status_code,
                            provider_name,
                            model_name,
                            _extract_error_summary(response, api_key),
                        )
                        break

                    if response.status_code in (401, 403):
                        logger.warning(
                            "AI auth %s provider=%s detail=%s; trying next endpoint",
                            response.status_code,
                            provider_name,
                            _extract_error_summary(response, api_key),
                        )
                        endpoint_rejected = True
                        break

                    if response.status_code != 200:
                        logger.warning(
                            "AI non-200 provider=%s model=%s status=%s detail=%s",
                            provider_name,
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
                        candidates = (
                            payload.get("candidates") if isinstance(payload, dict) else None
                        )
                        finish_reason = (
                            candidates[0].get("finishReason")
                            if isinstance(candidates, list)
                            and candidates
                            and isinstance(candidates[0], dict)
                            else "UNKNOWN"
                        )
                        logger.warning(
                            "AI 200 empty output provider=%s model=%s structured=%s finish=%s",
                            provider_name,
                            model_name,
                            structured,
                            finish_reason,
                        )
                        continue

                    reply_text, selected_ids = extracted
                    return GeminiChatResult(
                        reply=reply_text,
                        selected_product_ids=selected_ids,
                        model_used=f"{provider_name}:{model_name}",
                    )

                if endpoint_rejected:
                    break

    return None
