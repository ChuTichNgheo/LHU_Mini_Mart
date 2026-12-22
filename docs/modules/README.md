# Bản đồ Tài liệu Module (`docs/modules/README.md`)

Danh mục ánh xạ chính xác giữa **17 module Backend** (`services/api/app/modules/`), **các tính năng Frontend** (`apps/customer`, `apps/management`) và **gói dùng chung** (`packages/`) của **LHU Mini Mart**.

> **Quy tắc tự đồng bộ:** Khi thêm hoặc xóa bất kỳ module nào trong `services/api/app/modules/`, `apps/customer/src/features/` hoặc `apps/management/src/features/`, phải cập nhật bảng này ngay và kiểm tra bằng `node scripts/check-ai-env.mjs`.

| Module Backend (`services/api/app/modules/`) | Customer (`apps/customer/src/features/`) | Management (`apps/management/src/features/`) | Trách nhiệm cốt lõi |
| :--- | :--- | :--- | :--- |
| `auth` | `auth` | RBAC (`LoginScreen`, `ManagementLayout`) | Google OAuth 1 chạm, đăng nhập mật khẩu mạnh, chống brute-force + Captcha, xác minh LHU, phân quyền 4 vai trò (`CUSTOMER/VENDOR/SHIPPER/ADMIN`). |
| `campuses` | `campus-map` | `campus-map` | 9 địa điểm LHU (`1–6, D, K, T`), trạng thái 2 lớp (`campus_status` vs `vendor_status`), phòng dự phòng hợp lệ (`pickup_locations`), bản đồ MapLibre GL JS đa lớp. |
| `allocation` | — | `allocation` | Cấu hình động vùng, trạm nhận hàng, shipper, khung giờ đợt giao, biểu phí kèm snapshot khóa theo từng đợt (`allocation_snapshots`). |
| `vendors` | `products` (`/quan/[slug]`) | `vendors`, `vendor-portal` | Quán đối tác & Kho LHU; giao diện Quán v2 tối giản (2 nút lớn, gom món, chuông Web Audio, in tem nhiệt 4 ô ẩn MSSV, chụp menu AI ra bản nháp `DRAFT`), Hybrid confirm, Vendor Compliance. |
| `student_shops` | `student-seller` (`/ban-hang`) | `moderation` | Góc Khởi Nghiệp / Shop Sinh viên LHU: đăng ký mở Shop, Admin duyệt hồ sơ Shop + duyệt từng sản phẩm (`PENDING_REVIEW → APPROVED`), giao Trạm `3k` hoặc `CAMPUS_MEETUP` `0đ` xác nhận 2 chiều. |
| `catalog` | `products`, `seo` | `cms-seo`, `inventory` | 4 ngành hàng (*Đồ ăn, Nước uống, Đồ ăn vặt, Học tập & Phòng thi*), slug/SEO meta, gallery ảnh, chip ghi chú 1 chạm, lọc theo nguồn hàng. |
| `inventory` | `products` | `inventory` | Tồn kho SKU Kho LHU (`stock_qty`, `held_qty`), hạn mức suất quán theo đợt/món (`slot_item_caps`) chống overselling (tăng suất không reset `sold_portions`). |
| `promotions` | `cart`, `checkout` | `promotions` | Mã giảm giá sinh viên (cố định VNĐ / phần trăm %, đơn tối thiểu, hạn dùng, giới hạn lượt). |
| `orders` | `cart`, `checkout`, `orders` | `dashboard`, `deliveries` | Giỏ hàng đa nguồn, tách `vendor_orders`, xử lý thiếu món & bồi hoàn do khách chọn, theo dõi đơn realtime 5 nấc & 3 nấc `CAMPUS_MEETUP`. |
| `payments` | `checkout` | `finance` | VietQR động chuẩn Napas + SePay Webhook (idempotent, tự nhả suất sau 10p) + tiền mặt tại trạm (COD); đối soát cuối đợt `95%/5%` (hoặc `0–3%` Shop SV) chống chi trả trùng, biểu đồ `recharts` + CSV. |
| `deliveries` | `orders` | `deliveries`, `shipper-portal` | Phối hợp `packages/lhu-delivery-engine`: phí ship đợt (`3k/+2k/+3k`), sức chứa giỏ xe quy đổi, mã vé 4 ký tự phân ngăn `A–F` (`B482`), Shipper v2 quét QR & chụp ảnh dự phòng WebP. |
| `reviews` | `products`, `orders` | `moderation` | Đánh giá O2O đã xác thực mua hàng (chấm sao + upload ảnh WebP), kiểm duyệt `PUBLISHED/HIDDEN`, sinh `AggregateRating` JSON-LD. |
| `media` | `student-seller`, `orders` | `cms-seo`, `vendor-portal`, `shipper-portal` | Storage Adapter (`LOCAL` Docker volume hoặc Cloudflare R2), tự nén WebP + thumbnail `420w` bằng `Pillow`. |
| `blog` | `blog`, `contact`, `seo` | `cms-seo` | Shoppable Blog (`[[product:slug]]`), chuyên mục, tìm kiếm, bài liên quan, SERP Preview, On-Demand Revalidate ISR, form liên hệ & nút Zalo/Facebook. |
| `ai_assistant` | `ai-assistant` | `dev-console`, `vendor-portal` | Trợ lý AI hiểu toàn bộ web (sản phẩm, quán/Shop SV, 9 cơ sở, trạm A–F, mã giảm giá, Blog SEO) qua Google Gemini Developer API khóa chuẩn `AQ.` (`gemini-3.5-flash-lite`), quản trị hạn mức lượt gọi theo phút/ngày động trên Admin Dev Console, và quét ảnh menu quán tạo bản nháp `DRAFT`. |
| `notifications` | PWA Alerts | `dashboard` | Nhắc giờ khóa đợt, nhắc nhận hàng tại trạm, cảnh báo quán trễ xác nhận >5p, Telegram Ops Bot cho chủ sàn. |
| `ops` | `checkout`, `orders`, `config` | `dashboard`, `dev-console`, `vendor-portal`, `shipper-portal` | SSE Event Bus (`/api/v1/ops/stream`), Telemetry, Feature Flags (`GET /api/v1/config/flags`, `PUT /api/v1/ops/feature-flags`, `site_settings`), Webhook Logs + Replay, Audit Logs, Test Telegram, chạy worker nhả suất & Backup DB 1 chạm. |

---

## Các gói dùng chung (`packages/`)

- `packages/lhu-delivery-engine`: Engine tính phí ship, sức chứa giỏ xe, mã ngăn `A–F` và gợi ý Smart Combo.
- `packages/shared-types`: Hợp đồng TypeScript (DTOs, Enums, trạng thái) dùng chung giữa Customer & Management.
- `packages/api-client`: Client gọi REST/SSE API chuẩn hóa cho toàn bộ Frontend.
