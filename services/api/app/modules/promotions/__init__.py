"""Module Promotions — Mã giảm giá sinh viên & kiểm tra điều kiện áp dụng."""

from app.modules.promotions.models import (
    DiscountType,
    Promotion,
    PromotionRedemption,
    PromotionScope,
)
from app.modules.promotions.router import router

__all__ = ["DiscountType", "Promotion", "PromotionRedemption", "PromotionScope", "router"]
