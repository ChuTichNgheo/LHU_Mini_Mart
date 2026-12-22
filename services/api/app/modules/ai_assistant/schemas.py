"""Pydantic schemas cho AI Assistant, FastMCP Tools & Guardrail 4 lớp Chụp Menu."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

AiConfidenceLevel = Literal["HIGH", "MEDIUM", "LOW"]
AiKeyStatusLiteral = Literal["CONFIGURED_AQ", "MISSING", "INVALID_PREFIX"]


class AiChatHistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(..., min_length=1, max_length=600)


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=2, max_length=600)
    budget_vnd: int | None = Field(default=None, ge=5000, le=500_000)
    need_tag: Literal["EXAM_ROOM", "RAINY_DAY", "END_OF_MONTH", "LUNCH", "STUDY_GROUP"] | None = (
        None
    )
    history: list[AiChatHistoryTurn] = Field(default_factory=list, max_length=8)


class AiSuggestedItem(BaseModel):
    product_id: uuid.UUID
    name: str
    source_type: str
    base_price: int


class AiChatResponse(BaseModel):
    reply: str
    mode: Literal["REAL_DB_TOOLS", "GEMINI_PROXY", "OLLAMA_PROXY"]
    tools_used: list[str] = Field(default_factory=list)
    suggested_items: list[AiSuggestedItem] = Field(default_factory=list)


class DetectedMenuDishInput(BaseModel):
    detected_name: str = Field(..., min_length=1, max_length=120)
    confidence: AiConfidenceLevel = "HIGH"
    cropped_image_url: str = Field(..., min_length=8, max_length=500)
    bounding_box: tuple[float, float, float, float] | None = None

    @field_validator("cropped_image_url")
    @classmethod
    def check_url(cls, value: str) -> str:
        cleaned = value.strip()
        if not (
            cleaned.startswith("https://")
            or cleaned.startswith("http://")
            or cleaned.startswith("/media/")
        ):
            raise ValueError("URL ảnh chỉ chấp nhận http://, https:// hoặc /media/")
        return cleaned


class VendorMenuDraftRequest(BaseModel):
    vendor_id: uuid.UUID
    detected_dishes: list[DetectedMenuDishInput] = Field(..., min_length=1, max_length=12)


class AiMenuDraftItemOut(BaseModel):
    """Guardrail 4 lớp — khớp AiMenuDraftItemSchema (shared-types/src/vendor.ts)."""

    model_config = ConfigDict(extra="forbid")

    draft_id: uuid.UUID
    vendor_id: uuid.UUID
    status: Literal["DRAFT"] = "DRAFT"
    detected_name: str
    matched_memory_id: uuid.UUID | None
    confidence: AiConfidenceLevel
    suggested_price_vnd: int | None
    quick_price_options_vnd: list[int] = Field(default_factory=lambda: [20000, 25000, 30000, 35000])
    suggested_max_portions: int = 20
    cropped_image_url: str
    bounding_box: tuple[float, float, float, float] | None = None


class UpsertDishMemoryRequest(BaseModel):
    display_name: str = Field(..., min_length=1, max_length=120)
    last_confirmed_price: int = Field(..., ge=0, le=100_000_000)
    sample_image_url: str | None = Field(default=None, max_length=500)


class VendorDishMemoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    vendor_id: uuid.UUID
    dish_name_normalized: str
    display_name: str
    last_confirmed_price: int
    sample_image_url: str | None
    updated_at: datetime


class McpToolDescriptor(BaseModel):
    name: str
    audience: Literal["CUSTOMER", "VENDOR"]
    access_mode: Literal["READ_ONLY", "DRAFT_ONLY"]
    description: str


class AiQuotaConfigOut(BaseModel):
    """Cấu hình & thống kê lượt gọi AI động hiển thị trên giao diện quản trị Admin."""

    enabled: bool
    per_minute_per_user: int = Field(..., ge=1, le=120)
    per_day_per_user: int = Field(..., ge=1, le=2000)
    per_minute_global: int = Field(..., ge=1, le=1000)
    per_day_global: int = Field(..., ge=1, le=50000)
    key_status: AiKeyStatusLiteral
    key_preview: str | None = None
    active_model: str
    fallback_models: list[str] = Field(default_factory=list)
    used_this_minute_global: int = Field(default=0, ge=0)
    used_today_global: int = Field(default=0, ge=0)
    minute_reset_after_seconds: int = Field(default=60, ge=1)
    day_reset_after_seconds: int = Field(default=86400, ge=1)
    updated_at: datetime | None = None


class UpdateAiQuotaConfigRequest(BaseModel):
    """Payload Admin cập nhật giới hạn lượt gọi AI theo phút & ngày tùy thời điểm."""

    enabled: bool = True
    per_minute_per_user: int = Field(..., ge=1, le=120)
    per_day_per_user: int = Field(..., ge=1, le=2000)
    per_minute_global: int = Field(..., ge=1, le=1000)
    per_day_global: int = Field(..., ge=1, le=50000)

    @model_validator(mode="after")
    def validate_bounds(self) -> UpdateAiQuotaConfigRequest:
        if self.per_day_per_user < self.per_minute_per_user:
            raise ValueError("Hạn mức 1 ngày mỗi khách phải lớn hơn hoặc bằng hạn mức 1 phút.")
        if self.per_day_global < self.per_minute_global:
            raise ValueError("Hạn mức 1 ngày toàn sàn phải lớn hơn hoặc bằng hạn mức 1 phút.")
        if self.per_minute_global < self.per_minute_per_user:
            raise ValueError("Hạn mức 1 phút toàn sàn phải lớn hơn hoặc bằng hạn mức mỗi khách.")
        if self.per_day_global < self.per_day_per_user:
            raise ValueError("Hạn mức 1 ngày toàn sàn phải lớn hơn hoặc bằng hạn mức mỗi khách.")
        return self


class AiConnectionTestOut(BaseModel):
    ok: bool
    key_status: AiKeyStatusLiteral
    model_used: str | None = None
    latency_ms: int | None = None
    detail: str
