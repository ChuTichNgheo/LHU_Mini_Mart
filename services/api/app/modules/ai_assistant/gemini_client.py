"""Client gọi Google Gemini REST API chuẩn Production cho Trợ lý AI LHU Mini Mart.

Hỗ trợ cả định dạng API key truyền thống (AIza...) và Auth Key mới của Google AI Studio (AQ....),
bám sát 100% danh mục thật từ PostgreSQL, khóa phạm vi tư vấn (chống lạm dụng làm bài tập hộ)
và trả về JSON có cấu trúc để Frontend hiện thẻ sản phẩm bấm thêm giỏ ngay.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass

import httpx

from app.core.config import Settings
from app.modules.ai_assistant.schemas import AiChatHistoryTurn, AiSuggestedItem

logger = logging.getLogger("lhu_mini_mart.ai.gemini")

_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
_FALLBACK_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash")

_RESPONSE_SCHEMA: dict[str, object] = {
    "type": "OBJECT",
    "properties": {
        "reply": {
            "type": "STRING",
            "description": (
                "Câu trả lời tiếng Việt ngắn gọn, thân thiện (2-4 câu), "
                "dùng dấu chấm phân cách tiền VNĐ (VD: 28.000đ)."
            ),
        },
        "selected_product_ids": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
            "description": (
                "Danh sách tối đa 3 product_id CHÍNH XÁC lấy từ danh mục thật "
                "được cung cấp; để mảng rỗng nếu câu hỏi không cần gợi ý món."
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


def _build_system_instruction(
    *,
    catalog: list[AiSuggestedItem],
    slots: list[dict[str, str]],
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
        catalog_lines = "(Hiện chưa có sản phẩm nào đang mở bán trong cơ sở dữ liệu đợt này.)"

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

    extra_hints: list[str] = []
    if budget_vnd is not None:
        extra_hints.append(f"Ngân sách khách đang lọc: tối đa {_format_vnd(budget_vnd)}.")
    if need_tag:
        extra_hints.append(f"Nhu cầu nhanh khách chọn: {need_tag}.")
    hint_block = "\n".join(extra_hints) if extra_hints else "(Không có bộ lọc cứng kèm theo.)"

    return (
        "Bạn là Trợ lý AI chính thức của LHU Mini Mart — sàn thương mại điện tử nội bộ "
        "phục vụ sinh viên và giảng viên Đại học Lạc Hồng (Biên Hòa, Đồng Nai).\n\n"
        "THÔNG TIN VẬN HÀNH THẬT CỦA LHU MINI MART:\n"
        "- Phục vụ 9 cơ sở LHU (1–6, Dược, KTX, GDTC); tuyến chính đang mở: "
        "Cơ sở 1, 2, 3 (Bửu Long), Dược, KTX.\n"
        "- 3 nguồn hàng: Kho LHU (nước uống, ăn vặt, đồ phòng thi), "
        "Quán đối tác (giá gốc 0% đội giá), và Shop Sinh viên LHU (tự giao sân trường 0đ).\n"
        "- Phí giao theo đợt: 3.000đ cho đơn đầu tiên; nhận tại Trạm Ngăn A–F bằng mã vé "
        "4 ký tự (VD: B482), không in MSSV hay SĐT lên tem giấy.\n"
        "- Thanh toán: Chuyển khoản VietQR 24/7 (giữ suất 10 phút) hoặc tiền mặt tại trạm.\n\n"
        "KHUNG GIỜ ĐỢT GIAO HIỆN TẠI:\n"
        f"{slot_lines}\n\n"
        "DANH MỤC SẢN PHẨM THẬT ĐANG MỞ BÁN:\n"
        f"{catalog_lines}\n\n"
        "NGỮ CẢNH BỔ SUNG:\n"
        f"{hint_block}\n\n"
        "QUY TẮC BẮT BUỘC (GUARDRAILS):\n"
        "1. PHẠM VI: Chỉ hỗ trợ tư vấn món ăn, đồ uống, đồ phòng thi, combo tiết kiệm, "
        "đặt đơn, giờ giao, trạm nhận A–F, mở Shop Sinh viên và thông tin LHU Mini Mart. "
        "Nếu hỏi chuyện ngoài lề (làm bài tập hộ, viết code, chính trị, tiểu luận...), "
        "từ chối ngắn gọn, lịch sự trong 1–2 câu và mời hỏi về món ăn/đồ dùng LHU.\n"
        "2. CHỐNG BỊA ĐẶT: Tuyệt đối KHÔNG tự bịa tên món, giá tiền hay mã sản phẩm ngoài "
        "'DANH MỤC SẢN PHẨM THẬT ĐANG MỞ BÁN'. Chỉ điền vào selected_product_ids những UUID "
        "chính xác từ danh sách trên (tối đa 3 món). Nếu danh mục đang trống, nói rõ thực đơn "
        "đợt này đang cập nhật và gợi ý xem mục Cẩm nang hoặc thử lại sau.\n"
        "3. PHONG CÁCH: Trả lời tiếng Việt tự nhiên, thân thiện, súc tích (2–4 câu), "
        "không dùng ký hiệu markdown ** hay emoji thừa, luôn viết tiền dạng 28.000đ.\n"
        "4. BẢO MẬT: Không tự ý xác nhận đặt đơn, hủy đơn hay thay đổi giá thay người dùng."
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
        str(part.get("text", "")) for part in parts if isinstance(part, dict)
    ).strip()
    if not raw_text:
        return None

    # Làm sạch nếu model bọc ```json ... ```
    cleaned = raw_text
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`").strip()
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        return raw_text[:600], []

    if not isinstance(parsed, dict):
        return raw_text[:600], []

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
    budget_vnd: int | None,
    need_tag: str | None,
) -> GeminiChatResult | None:
    """Gọi Gemini generateContent bất đồng bộ; trả về None nếu chưa cấu hình hoặc có lỗi mạng."""
    api_key = settings.GEMINI_API_KEY.strip()
    if not api_key:
        return None

    system_instruction = _build_system_instruction(
        catalog=catalog,
        slots=slots,
        budget_vnd=budget_vnd,
        need_tag=need_tag,
    )

    contents: list[dict[str, object]] = []
    for turn in history[-6:]:
        gemini_role = "user" if turn.role == "user" else "model"
        contents.append({"role": gemini_role, "parts": [{"text": turn.text}]})
    contents.append({"role": "user", "parts": [{"text": message}]})

    body: dict[str, object] = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": {
            "temperature": 0.45,
            "maxOutputTokens": 420,
            "responseMimeType": "application/json",
            "responseSchema": _RESPONSE_SCHEMA,
        },
    }

    preferred = settings.GEMINI_MODEL.strip() or "gemini-2.5-flash"
    models_to_try: list[str] = [preferred]
    for fallback_model in _FALLBACK_MODELS:
        if fallback_model not in models_to_try:
            models_to_try.append(fallback_model)

    async with httpx.AsyncClient(timeout=15.0) as client:
        for model_name in models_to_try:
            url = f"{_GEMINI_BASE_URL}/{model_name}:generateContent"
            try:
                response = await client.post(url, params={"key": api_key}, json=body)
            except httpx.HTTPError as exc:
                logger.warning("Gemini request error (%s): %s", model_name, type(exc).__name__)
                return None

            if response.status_code == 404:
                logger.warning("Gemini model %s returned 404, trying fallback model", model_name)
                continue

            if response.status_code != 200:
                logger.warning(
                    "Gemini non-200 status=%s model=%s", response.status_code, model_name
                )
                return None

            try:
                payload = response.json()
            except ValueError:
                return None

            extracted = _extract_json_payload(payload)
            if extracted is None:
                return None

            reply_text, selected_ids = extracted
            return GeminiChatResult(
                reply=reply_text,
                selected_product_ids=selected_ids,
                model_used=model_name,
            )

    return None
