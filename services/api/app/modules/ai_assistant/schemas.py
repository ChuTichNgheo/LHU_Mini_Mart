"""Pydantic schemas cho AI Assistant, FastMCP Tools & Guardrail 4 lớp Chụp Menu."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

AiConfidenceLevel = Literal["HIGH", "MEDIUM", "LOW"]


class AiChatHistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(..., min_length=1, max_length=600)


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=2, max_length=600)
    budget_vnd: int | None = Field(default=None, ge=5000, le=500_000)
    need_tag: Literal["EXAM_ROOM", "RAINY_DAY", "END_OF_MONTH", "LUNCH", "STUDY_GROUP"] | None = (
        None
    )
    history: list[AiChatHistoryTurn] = Field(default_factory=list, max_length=6)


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
        if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
            raise ValueError("URL ảnh cắt chỉ chấp nhận http:// hoặc https://")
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
