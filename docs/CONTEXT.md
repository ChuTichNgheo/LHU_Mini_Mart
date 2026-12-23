# CONTEXT.md — Trạng thái Sống của Dự án LHU Mini Mart

> **QUY TẮC BẮT BUỘC (GHI ĐÈ TẠI CHỖ):**
> File này là ảnh chụp trạng thái hiện tại duy nhất (giới hạn **≤ 150 dòng**). Sau mỗi milestone lớn hoặc thay đổi kiến trúc, **GHI ĐÈ trực tiếp** nội dung cũ — lịch sử chi tiết nằm ở Git.

---

## 1. Trạng thái Hiện tại (Current State)

- **Mô hình vận hành:** **Solo Founder — Website Thương mại Điện tử Bán Hàng Thật (2026)** tại ĐH Lạc Hồng (LHU).
- **Giai đoạn đang chạy:** Hoàn tất **Sửa toàn bộ lỗi dropdown/danh sách chọn trống (`Trạm Ngăn A–F`, `Đợt giao hàng`, `Cơ sở`, `Danh mục`, `Shipper`, `Điểm ghim`)** — tự khởi tạo idempotent 3 đợt giao (`MORNING_0730`, `LUNCH_1200`, `AFTERNOON_1530`) & 1 trạm Ngăn A–F mặc định (`is_pinned=false`) cho mỗi cơ sở chưa có trạm (`ensure_default_allocation` khi API startup + `POST /api/v1/allocation/seed-default`), đồng bộ `SeedAllocationResult`/`seedDefaultAllocation()` qua 3 lớp, bổ sung trạng thái tải/rỗng/khởi tạo cho mọi `<select>` & danh sách trống ở `apps/customer` và `apps/management`.
- **Bước tiếp theo:** Xem [docs/TASKS.md](./TASKS.md) & [docs/RUNBOOK.md](./RUNBOOK.md) — điền `deploy/.env.production` (gồm 3 biến `ADMIN_*`), triển khai Docker Compose + Caddy Auto HTTPS, nạp dữ liệu thực địa LHU và cài cron backup hằng đêm.
- **Stack Production:** `Next.js App Router PWA` (`apps/customer`) · `React + Vite` (`apps/management`) · `FastAPI + PostgreSQL + Redis + Alembic` (`services/api`) · `packages/lhu-delivery-engine`, `shared-types`, `api-client`.
- **Cổng local:** Customer `3000` · Management `5173` · API `8000` · PostgreSQL `5432` · Redis `6379`.
- **Biến môi trường (chỉ ghi tên, CẤM ghi giá trị):** `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`, `GOOGLE_CLIENT_ID`, `SEPAY_API_KEY`, `SEPAY_WEBHOOK_SECRET`, `GEMINI_API_KEY` (hoặc `OLLAMA_BASE_URL`).

---

## 2. Định hướng Kiến trúc & Bản sắc Đã chốt (2026 — Phase 1)

- **Feature Flags khóa mềm (`site_settings.feature_flags`):** Không xóa bảng DB hay sửa migration `0001`–`0008`; mặc định chỉ tắt **2 cờ** (`enable_student_shop`, `enable_express_delivery`) và mở sẵn **5 cờ** (`enable_promotions`, `enable_blog_cms`, `enable_ai_assistant`, `enable_reviews`, `enable_admin_map_home`) qua `GET /api/v1/config/flags` (Redis cache 60s), Admin bật/tắt live tại `Cấu hình` (`PUT /api/v1/ops/feature-flags` + SSE `FEATURE_FLAGS_UPDATED`).
- **Auth thật & Luồng lõi chạy mượt end-to-end:** Đăng ký/Đăng nhập thật bằng Gmail hoặc `@lhu.edu.vn` + mật khẩu mạnh (Argon2id + PyJWT + khóa tạm 15p sau 5 lần sai + Captcha tự lưu trữ, ẩn Google OAuth khi chưa cấu hình `GOOGLE_CLIENT_ID`), 2 nguồn hàng (`LHU_RETAIL` + `PARTNER_FOOD` 0% đội giá, 5% hoa hồng), Trạm Ngăn `A–F` (`3.000đ`, mã `B482`), mã giảm giá thật (`LHU10K`, `SINHVIEN`), VietQR Napas/SePay SSE & COD, Blog có chuyên mục/tìm kiếm/bài liên quan, Trợ lý AI & trang `/lien-he` (Form lưu DB + Zalo/Facebook), Privacy-by-Design.
- **Hệ thiết kế Royal Blue Minimalist (`#0A4396`) tách biệt 2 App:** Sạch hoàn toàn Warm Cream, 3D Clay, `LhuMascot` và `@phosphor-icons`; thống nhất icon nét mảnh `lucide-react`.
  - **`apps/customer`:** Duy nhất `Be Vietnam Pro` (`tabular-nums`), nền `#FFFFFF`/`#F5F7FA`, dải đợt giao `#EBF3FF`, cột danh mục dọc bên trái + lưới sản phẩm 2 cột (mobile) / 4 cột (desktop), nút `+` `#FFD600`, Bottom Nav 4 tab, `/orders` tab gạch chân + vé `B482`, `/auth` tối giản.
  - **`apps/management`:** `Be Vietnam Pro` + `JetBrains Mono` (chỉ cho mã đơn `#042`, mã ngăn `B482`, tiền đối soát); Admin Desktop có sidebar `#0A4396` & trang chủ **Bảng Điều phối Đơn Live** (4 KPI + bảng đơn 70% kèm nút `Tiếp quản` Hybrid SLA >5p + cột phải `Shipper đang gom` & `Đối soát 95/5` xuất CSV); Mobile Vendor KDS & Shipper 2 bước (`Gom tại quán → Phát Trạm A–F`) header `#0A4396`, nút `≥ 48px`, tem nhiệt 58mm sắc nét không linh vật.

---

## 3. Bản đồ Code Thực tế (Tự động cập nhật — Không sửa tay bên trong thẻ)

<!-- AUTO_SYNC:START -->
_Tự động đồng bộ lúc: `2026-12-22 15:27 UTC` bởi `scripts/sync-context.mjs`_

| Khu vực | Số file | Trạng thái | Phân bổ chính |
| :--- | :---: | :--- | :--- |
| `apps/customer` | `103` | Đang hoạt động | 9 file gốc, `public` (7), `src/app` (29), `src/components` (6), `src/features` (46), +1 mục khác |
| `apps/management` | `59` | Đang hoạt động | 7 file gốc, `public` (7), `src` (4), `src/components` (3), `src/features` (29), +1 mục khác |
| `services/api` | `145` | Đang hoạt động | 4 file gốc, `alembic` (2), `alembic/versions` (9), `app` (2), `app/core` (18), +4 mục khác |
| `packages/` | `31` | Đang hoạt động | `api-client` (2), `api-client/src` (2), `api-client/tests` (1), `lhu-delivery-engine` (2), `lhu-delivery-engine/src` (7), +4 mục khác |
| `deploy/` | `7` | Đang hoạt động | 2 file gốc, `caddy` (1), `docker` (3), `nginx` (1) |
| `scripts/` | `9` | Đang hoạt động | `backup` (6), 3 file gốc |
| `docs/` | `14` | Đang hoạt động | `adr` (4), 9 file gốc, `modules` (1) |

**File code/script hiện có (tóm tắt gọn):**
- **apps/customer:** `apps/customer/.env`, `apps/customer/.env.example`, `apps/customer/next-env.d.ts`, `apps/customer/next.config.ts`, `apps/customer/package.json`, `apps/customer/postcss.config.mjs` *(+97 file khác)*
- **apps/management:** `apps/management/.env.example`, `apps/management/.env.local`, `apps/management/index.html`, `apps/management/package.json`, `apps/management/public/apple-touch-icon.png`, `apps/management/public/favicon-48x48.png` *(+53 file khác)*
- **services/api:** `services/api/.env.example`, `services/api/.env.local`, `services/api/alembic/env.py`, `services/api/alembic/script.py.mako`, `services/api/alembic/versions/0001_init_audit_logs.py`, `services/api/alembic/versions/0002_auth_campuses_vendors.py` *(+139 file khác)*
- **packages:** `packages/api-client/package.json`, `packages/api-client/src/client.ts`, `packages/api-client/src/index.ts`, `packages/api-client/tests/client.test.ts`, `packages/api-client/tsconfig.json`, `packages/lhu-delivery-engine/package.json` *(+25 file khác)*
- **deploy:** `deploy/.env.production.example`, `deploy/caddy/Caddyfile`, `deploy/docker/api.Dockerfile`, `deploy/docker/customer.Dockerfile`, `deploy/docker/management.Dockerfile`, `deploy/nginx/management.conf` *(+1 file khác)*
- **scripts:** `scripts/backup/audit_secrets.py`, `scripts/backup/backup.ps1`, `scripts/backup/backup.sh`, `scripts/backup/README.md`, `scripts/backup/restore.ps1`, `scripts/backup/restore.sh` *(+3 file khác)*
<!-- AUTO_SYNC:END -->

---

## 4. Tối đa 3 Thay đổi Gần nhất (Rolling Window — Xóa dòng cũ nhất khi thêm mới)

1. `2026-12-23`: **Sửa toàn bộ lỗi không hiện danh sách để chọn (`services/api` + `packages/shared-types` + `packages/api-client` + `apps/customer` + `apps/management`):** Kiểm tra toàn bộ 15 `<select>` & dữ liệu DB phát hiện `pickup_stations` (`0`) và `delivery_slots` (`0`) chưa được tự khởi tạo như `campuses`/`categories`. Đã thêm `ensure_default_allocation()` idempotent (tự chạy khi API startup trừ `APP_ENV=test`) và `POST /api/v1/allocation/seed-default` (Admin RBAC, audit log) khởi tạo 3 đợt giao (`MORNING_0730`, `LUNCH_1200`, `AFTERNOON_1530`) & 1 trạm Ngăn A–F (`is_pinned=false`) cho từng cơ sở chưa có trạm; đồng bộ `SeedAllocationResult`/`seedDefaultAllocation()`; nạp trực tiếp vào DB local (`9` trạm, `3` đợt giao). Đồng thời chuẩn hóa trạng thái loading/empty, khóa stale ID & nút `Tải lại`/`Khởi tạo Trạm & Đợt giao` trên `checkout-view.tsx`, `login-panel.tsx`, `seller-studio-view.tsx`, `AllocationConfigPage.tsx`, `LhuCampusMap.tsx`, `ShipperPortalPage.tsx`.
2. `2026-12-23`: **Sửa lỗi thiếu danh mục món ăn & tối ưu UX Chụp món AI (`services/api` + `packages/shared-types` + `packages/api-client` + `apps/management`):** Tách `_insert_missing_core_categories()` và thêm `ensure_default_categories()` idempotent trong `catalog/service.py`, gọi tự động khi API startup ở `main.py` (trừ `APP_ENV=test`) để DB Production mới luôn đủ 6 danh mục mặc định. Đồng bộ `SeedCategoriesResult` & `seedCoreCategories()` qua `shared-types`/`api-client`/`management-api`. Làm rõ 3 trạng thái danh mục (`Đang tải` / `Chưa có danh mục + Tải lại` / danh sách) ở `VendorProductModal`, `AiMenuCaptureModal` & `VendorPortalPage`, tắt tooltip tiếng Anh bằng `noValidate`, chặn gửi `category_id: ""` gây `422`, thêm banner Admin **Khởi tạo 6 danh mục mặc định** ở `InventoryPage`, và sửa badge AI chỉ hiện **`AI khớp trí nhớ quán`** khi có `matched_memory_id` (món mới hiện **`AI nhận diện món mới`**).
3. `2026-12-22`: **Sửa dứt điểm lỗi AI báo "Mô hình AI cấu hình hiện không khả dụng" (`services/api/app/modules/ai_assistant/gemini_client.py` + `config.py` + `.env*.example`):** Kiểm tra live phát hiện `gemini-2.0-flash`, `gemini-2.5-flash`, `gemini-2.5-flash-lite` đều trả `404 NOT_FOUND`, trong khi model 3.x đang sống (`gemini-3.1-flash-lite` ~1.5s, `gemini-3.5-flash-lite`) trước đó lại bị đưa nhầm vào `_INVALID_OR_DEPRECATED_MODELS`. Đã đổi mặc định sang `gemini-3.1-flash-lite` (fallback `gemini-3.5-flash-lite`, `gemini-flash-lite-latest`, `gemini-flash-latest`), thêm **tự chữa lành** (cooldown 30p cho `404` / 2p cho `429`/`503`/timeout, nhớ model khỏe gần nhất, timeout từng lượt 7s trong tổng 15s để failover ngay thay vì ngắt sớm, và tự gọi `GET /v1beta/models` nếu toàn bộ fallback đều `404`) áp dụng cho cả Chat, Vision và `Test kết nối AI`. Smoke test live trả `OK 1.47s`.
