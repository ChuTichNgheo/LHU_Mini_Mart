"""Tiện ích chuẩn hóa & kiểm tra tọa độ bản đồ WGS84 (map_x = lng, map_y = lat)."""

from __future__ import annotations

import math

from pydantic import BaseModel, Field, model_validator


def validate_wgs84_pair(
    map_x: float | None,
    map_y: float | None,
    *,
    is_pinned: bool = False,
) -> tuple[float | None, float | None]:
    """Đảm bảo cặp tọa độ WGS84 hợp lệ (-180..180, -90..90) và đủ cặp khi gắn ghim."""
    if map_x is not None and (not math.isfinite(map_x) or map_x < -180.0 or map_x > 180.0):
        raise ValueError("Kinh độ (map_x / lng) phải nằm trong khoảng [-180, 180]")
    if map_y is not None and (not math.isfinite(map_y) or map_y < -90.0 or map_y > 90.0):
        raise ValueError("Vĩ độ (map_y / lat) phải nằm trong khoảng [-90, 90]")
    if (map_x is None) != (map_y is None):
        raise ValueError("Cần truyền đủ cả kinh độ (map_x) và vĩ độ (map_y) hoặc để cả hai trống")
    if is_pinned and (map_x is None or map_y is None):
        raise ValueError("Cần cung cấp đủ kinh độ (map_x) và vĩ độ (map_y) khi gắn ghim lên bản đồ")
    return map_x, map_y


class MapPinUpdate(BaseModel):
    """Payload gắn hoặc gỡ ghim vị trí WGS84 trên bản đồ điều phối."""

    map_x: float | None = Field(
        default=None, ge=-180.0, le=180.0, allow_inf_nan=False, description="Kinh độ WGS84 (lng)"
    )
    map_y: float | None = Field(
        default=None, ge=-90.0, le=90.0, allow_inf_nan=False, description="Vĩ độ WGS84 (lat)"
    )
    is_pinned: bool = True

    @model_validator(mode="after")
    def check_pin_coords(self) -> MapPinUpdate:
        validate_wgs84_pair(self.map_x, self.map_y, is_pinned=self.is_pinned)
        return self
