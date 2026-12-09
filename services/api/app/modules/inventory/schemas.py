"""Pydantic schemas cho module Inventory khớp packages/shared-types/src/catalog.ts."""

from __future__ import annotations

import uuid
from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class InventoryUpsertRequest(BaseModel):
    sku: str = Field(..., min_length=2, max_length=48)
    stock_qty: int = Field(..., ge=0, le=100_000)
    expiry_date: date | None = None
    cost_price: int = Field(..., ge=0, le=100_000_000)


class InventoryItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    product_id: uuid.UUID
    sku: str
    stock_qty: int
    held_qty: int
    expiry_date: date | None
    cost_price: int

    @property
    def available_qty(self) -> int:
        return max(0, self.stock_qty - self.held_qty)


class SlotCapUpsertRequest(BaseModel):
    slot_id: uuid.UUID
    service_date: date
    product_id: uuid.UUID
    max_portions: int = Field(..., ge=0, le=5000)


class SlotItemCapOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slot_id: uuid.UUID
    service_date: date
    vendor_id: uuid.UUID
    product_id: uuid.UUID
    max_portions: int
    sold_portions: int
    held_portions: int


class StockQuantityRequest(BaseModel):
    qty: int = Field(..., ge=1, le=500)
