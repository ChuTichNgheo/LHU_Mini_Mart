# TASKS.md — Bảng Việc Đang Làm & Sắp Làm (Living Backlog)

> **Quy tắc ghi đè tại chỗ:** File này chỉ giữ các đầu việc **đang chạy và sắp làm** (những giai đoạn đã hoàn tất nằm trong lịch sử Git và `docs/adr/`). Khi hoàn thành 1 pha lớn, xóa bảng cũ và ghi đè bằng pha tiếp theo.

---

## Pha hiện tại: Chuẩn bị Go-Live & Vận hành Thật tại ĐH Lạc Hồng

| Hạng mục | Nội dung cụ thể | Tiêu chí Hoàn thành (`DoD`) | Trạng thái |
| :--- | :--- | :--- | :---: |
| **Môi trường AI dài hạn** | Dọn tài liệu cũ, tách `DOMAIN_CONTEXT.md`, `RUNBOOK.md`, `docs/adr/`, bộ 7 skills điều hướng, `check-ai-env.mjs` và hook an toàn | `node scripts/check-ai-env.mjs` báo 0 lỗi, `audit_secrets.py` 0 rò rỉ | `DONE` |
| **Điều phối Campus-First & Map V3 (Đợt 1–4)** | Bỏ `delivery_zones`, chuyển N–N `vendor_campuses`/`shipper_campuses`, Bản đồ MapLibre V3 (Spotlight, Pin Studio), Admin 3 cột chọn cơ sở hàng loạt & Shipper Checkpoint SSE (không GPS nền) | `pytest`, `vitest`, production build `customer` & `management`, `check-ai-env.mjs`, `audit_secrets.py` đều xanh 100% | `DONE` |
| **Tái cấu trúc UX/UI Royal Blue & Feature Flags (Phase 1)** | Khóa mềm 7 luồng nặng qua `site_settings.feature_flags` (`GET /api/v1/config/flags`, Admin toggle + API guards), tái thiết kế Royal Blue Minimalist (`#0A4396`) cho `apps/customer` (bỏ 3D Clay & `LhuMascot`) và `apps/management` (Admin Bảng Điều phối Đơn Live + Mobile KDS/Shipper 2 bước + tem nhiệt 58mm sạch) | `pytest`, `vitest`, production build `customer` & `management`, `check-ai-env.mjs`, `audit_secrets.py` đều xanh 100% | `DONE` |
| **Cấu hình `.env` thật** | Điền `deploy/.env.production`: Domain, Postgres, `JWT_SECRET`, SePay + Webhook Secret, Google OAuth, Telegram Ops Bot, GA4/GSC | Chạy thử thanh toán VietQR thật, đăng nhập Google 1 chạm, nhận cảnh báo Telegram | `TODO` |
| **Triển khai VPS + HTTPS** | Trỏ DNS, chạy `docker compose --env-file deploy/.env.production up -d --build`, chạy `alembic upgrade head`, kiểm tra Caddy Auto-HTTPS | `https://<domain>`, `quanly.<domain>`, `api.<domain>/health` đều 200 OK | `TODO` |
| **Nạp dữ liệu thực địa LHU** | Nhập danh sách quán đối tác đầu tiên, tồn kho SKU Kho LHU, danh sách phòng học / KTX hợp lệ vào DB & kiểm tra khung giờ đợt giao | Đặt thử thành công 1 đơn hoàn chỉnh qua cả 4 vai trò (Khách → Quán → Shipper → Admin đối soát) | `TODO` |
| **Sao lưu tự động định kỳ** | Cài cron `scripts/backup/backup.sh` hằng đêm `02:00` + đồng bộ bản nén ra lưu trữ ngoài VPS + chạy thử `restore.sh` | Kiểm chứng khôi phục DB từ file backup thành công | `TODO` |
