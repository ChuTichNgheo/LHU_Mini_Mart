"""API Router cho AI Assistant & FastMCP Guardrail (/api/v1/ai)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rate_limit import rate_limit_dependency
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.ai_assistant import service
from app.modules.ai_assistant.mcp_tools import MCP_TOOL_DESCRIPTORS
from app.modules.ai_assistant.schemas import (
    AiChatRequest,
    AiChatResponse,
    AiMenuDraftItemOut,
    McpToolDescriptor,
    UpsertDishMemoryRequest,
    VendorDishMemoryOut,
    VendorMenuDraftRequest,
)

router = APIRouter(prefix="/api/v1/ai", tags=["AI Assistant & FastMCP"])

# Guardrail Lớp 4: Giới hạn tốc độ gọi AI chống đốt API key
_ai_rate_limit = rate_limit_dependency(limit=20, window_seconds=60, scope="ai")


@router.get("/mcp/tools", response_model=ApiResponse[list[McpToolDescriptor]])
async def list_mcp_tools(request: Request) -> ApiResponse[list[McpToolDescriptor]]:
    return ApiResponse(
        data=MCP_TOOL_DESCRIPTORS,
        request_id=getattr(request.state, "request_id", None),
    )


@router.post(
    "/chat",
    response_model=ApiResponse[AiChatResponse],
    dependencies=[Depends(_ai_rate_limit)],
)
async def ai_chat(
    request: Request,
    payload: AiChatRequest,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AiChatResponse]:
    data = await service.handle_customer_chat(db, payload)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/vendor-menu-draft",
    response_model=ApiResponse[list[AiMenuDraftItemOut]],
    dependencies=[Depends(_ai_rate_limit)],
)
async def generate_menu_draft(
    request: Request,
    payload: VendorMenuDraftRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[AiMenuDraftItemOut]]:
    data = await service.generate_vendor_menu_draft(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.put(
    "/vendors/{vendor_id}/dish-memory",
    response_model=ApiResponse[VendorDishMemoryOut],
)
async def save_dish_memory(
    request: Request,
    vendor_id: uuid.UUID,
    payload: UpsertDishMemoryRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorDishMemoryOut]:
    data = await service.upsert_vendor_dish_memory(db, vendor_id, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
