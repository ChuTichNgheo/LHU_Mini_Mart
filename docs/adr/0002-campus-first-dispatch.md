# ADR-0002: Điều phối Campus-First Nhiều–Nhiều & Shipper Checkpoint SSE

- **Ngày:** 2026-12-21
- **Trạng thái:** Accepted

## Bối cảnh
Mô hình chia vùng cứng (`delivery_zones`: Vùng A / Vùng B) bó buộc mỗi Cơ sở, Quán đối tác và Shipper vào duy nhất 1 vùng cố định (`zone_id`). Thực tế tại ĐH Lạc Hồng, một quán quanh khu Bửu Long có thể phục vụ đồng thời nhiều cơ sở (CS 1, 2, 3, D, K), còn Shipper thường linh hoạt gom đơn theo ca sáng/trưa/tối thay vì đứng cố định một vùng. Bên cạnh đó, việc theo dõi Shipper bằng GPS nền liên tục gây hao pin nặng trên điện thoại tầm trung ngoài nắng và làm tăng rủi ro riêng tư.

## Quyết định
1. **Bỏ hoàn toàn bảng `delivery_zones` và cột `zone_id`** (Alembic `0008_campus_first_dispatch`): chuyển sang quan hệ nhiều–nhiều `vendor_campuses` và `shipper_campuses`; đổi `allocation_snapshots.zone_config_json` → `campus_routes_json`.
2. **Bản đồ sạch WGS84 có kiểm duyệt (`is_pinned`):** Mọi Cơ sở, Trạm và Quán lưu tọa độ `map_x`/`map_y` (WGS84 nullable) + `is_pinned` (mặc định `false`); chỉ điểm Admin tự gắn ghim trong Pin Studio mới vẽ lên `LhuCampusMap` v3 cùng khung camera `site_settings.map_bounds` và nhóm chọn nhanh `site_settings.campus_presets`.
3. **Shipper Checkpoint Tracking qua SSE (không GPS nền):** Khi Shipper bấm các mốc thao tác thật (`COLLECTING_AT_VENDOR` → `COLLECTED_VENDOR` → `HEADING_TO_STATION` → `AT_STATION`), Backend bắn sự kiện SSE `SHIPPER_CHECKPOINT` lên `OPS_LIVE_CHANNEL` để bản đồ tự di chuyển huy hiệu tới đúng ghim Quán/Trạm kèm giờ cập nhật và sức chứa giỏ xe.

## Lý do
- Phản ánh đúng địa bàn 9 cơ sở LHU: Admin chọn nhiều cơ sở trên lưới 3×3 (hoặc dùng Preset `Cụm chính`, `Tối KTX`) để bật/khóa hàng loạt và gán Shipper tức thì.
- Giữ chi phí hạ tầng **0đ** (OpenFreeMap Vector Tiles + SSE nội bộ FastAPI + Google Maps link 0đ), tiết kiệm pin cho Shipper và không phát sinh dữ liệu lịch sử vị trí cá nhân.

## Hệ quả & Ràng buộc
- **Lợi ích:** Điều phối linh hoạt mọi tổ hợp cơ sở, lọc sản phẩm/quán chính xác theo `campus_id`, giao diện Admin & Bản đồ gọn sạch tuyệt đối.
- **Ràng buộc:** Mọi điểm mới tạo đều chưa hiện trên bản đồ cho tới khi Admin cắm ghim (`is_pinned = true`); trạng thái checkpoint hiện lưu bộ nhớ đệm thời gian thực (reset khi khởi động lại API, không lưu vết GPS lịch sử).
