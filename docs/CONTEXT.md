# CONTEXT.md — Trạng thái Sống của Dự án LHU Mini Mart

> **QUY TẮC BẮT BUỘC (GHI ĐÈ TẠI CHỖ):**
> File này là ảnh chụp trạng thái hiện tại duy nhất (giới hạn **≤ 150 dòng**). Sau mỗi lần thêm/sửa/xóa code hoặc chốt thiết kế, **GHI ĐÈ trực tiếp** nội dung cũ — tuyệt đối **KHÔNG nối dài lịch sử** (lịch sử đầy đủ nằm ở Git).

---

## 1. Trạng thái Hiện tại (Current State)

- **Giai đoạn đang chạy:** `Hoàn tất 100% Phase 1 (T01–T02) & Phase 2 Backend (T03–T07)` → **Sẵn sàng đẩy 1 lần toàn bộ 5 migration (29 bảng) lên Supabase và chuyển sang `Phase 3` (`T08` Customer PWA) hoặc `Phase 4` (`T11` Management Web)**
- **Bước tiếp theo:** Thực hiện **`T08`** (`apps/customer` — Khung Next.js PWA, Design System & SEO Core) hoặc **`T11`** (`apps/management` — Khung RBAC & Giao diện Quán 2 nút) theo [docs/TASKS.md](TASKS.md).
- **Tiêu chuẩn Kỹ thuật & Teamwork:** Code theo chuẩn **hiệu năng tối ưu & bảo mật production** (Pydantic/Zod validation, RBAC server-side, rate-limit, chống SQLi/XSS/CSRF, idempotency, caching — không hạ chuẩn sang code đơn giản). Chủ dự án điều phối AI xây toàn bộ hệ thống và xuất kèm bản giải thích ngắn từng phần để thành viên tải đẩy commit đều các tuần & tự tin vấn đáp/sửa 10 phút.
- **Stack đã chốt (100% Mã nguồn mở — GV đã duyệt thay WordPress):** `Next.js PWA` (`apps/customer`) · `React + Vite` (`apps/management`) · `MapLibre GL JS` (bản đồ ẩn POI + link chỉ đường Google Maps 0đ) · `FastAPI + PostgreSQL + Redis` (`services/api`) · `FastMCP + Gemini Vision/Pillow` · `packages/lhu-delivery-engine`.
- **Cổng local dự kiến:** Customer `3000` · Management `5173` · API `8000` · PostgreSQL `5432` · Redis `6379`.
- **Biến môi trường (chỉ ghi tên, CẤM ghi giá trị):** `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `SEPAY_API_KEY`, `SEPAY_WEBHOOK_SECRET`, `GEMINI_API_KEY` (hoặc `OLLAMA_BASE_URL`).

---

## 2. Hợp đồng & Quyết định Đã Chốt (5/5 Phiên Co-Design)

- **Phiên 1 — 2 Plugin tự xây (TC 4) & FastMCP Guardrail:**
  - **Plugin A (`LHU Campus Delivery & Locker`):** 9 điểm `1–6, D, K, T` (Vùng A: `3, K, D`; Vùng B: `1, 2`; còn lại `LOCKED`), phí ship `3k` đơn đầu / `+2k` cùng quán / `+3k` khác quán (Giao liền `12k/2km + 3k/km` `LOCKED`), sức chứa giỏ xe quy đổi, mã ngăn 4 ký tự `A–F` (`B482`).
  - **Plugin C (`LHU Smart Combo`):** Ghép combo đa ngành theo ngân sách & nhu cầu (*Combo Phòng Thi*, *Combo Trời Mưa*, *Cứu đói cuối tháng*).
  - **FastMCP mini + Guardrail 4 lớp:** Khách tra món/suất/đơn thật + gợi ý combo; Quán chụp 1 ảnh/món hoặc cả khay → Gemini Vision + `Pillow` cắt ảnh + tra `vendor_dish_memory` riêng từng quán → luôn ra `DRAFT` chờ bấm mở bán.
- **Phiên 2 — Giao diện Khách hàng (`apps/customer`):** Phong cách **Hướng 2 (GS25 / 7-Eleven tối giản)**, phân màu + icon cho 4 ngành hàng, tương phản cao đọc rõ ngoài nắng, `tabular-nums`; 4 thanh đầu trang (*Đếm ngược khóa chuyến*, *Lọc `<20k` / `20k–35k` / `Cứu đói cuối tháng`*, *Nút gấp Sắp vào phòng thi*, *Đặt lại đơn quen*).
- **Phiên 3 — Giao diện Quán (`Vendor Portal`):** Bố cục **2 Tab lớn** (`CẦN LÀM NGAY` có khối gom tổng + nút `HẾT MÓN NÀY` + thẻ đơn nổi bật khung 4 ô Tem giấy cấm lộ MSSV | `ĐÃ XONG & TIỀN HÔM NAY`), nút camera nổi `+ CHỤP MÓN HÔM NAY` (chụp 1 món / cả khay / chọn thư viện → duyệt nháp chỉnh nhanh `±5k` & suất `10|20|30`), âm báo + Hybrid Override quá 5–10p.
- **Phiên 4 — Bản đồ Riêng, Shipper & Admin:** **Admin Map-First (Phương án B)** với **MapLibre GL JS** ẩn POI mặc định chỉ hiện 9 cơ sở + quán hợp tác kèm badge `[Màu trạng thái] Tên · 8/12`, gom cụm chống đè chữ + nút chỉ đường Google Maps 0đ; **Shipper 3 bước** (*Thu gom → Trạm ngăn A–F → Quá giờ/Phòng dự phòng*).
- **Phiên 5 — 4 Ngành hàng & 20 Bài SEO:** Kho LHU bán lẻ SKU liên tục (*Đồ ăn vặt, Nước uống, Đồ dùng học tập & Tiện ích hằng ngày như khẩu trang, áo mưa — danh mục mở*) + Quán đối tác (0% đội giá, 5% hoa hồng); **20 bài SEO = 4 chuyên mục × 5 bài** (*Ăn gì quanh LHU*, *Góc Học tập & Mùa thi*, *Đồ ăn vặt & Nước uống hot*, *Cẩm nang LHU Mini Mart*).

---

## 3. Bản đồ Code Thực tế (Tự động cập nhật — Không sửa tay bên trong thẻ)

<!-- AUTO_SYNC:START -->
_Tự động đồng bộ lúc: `2026-12-09 02:02 UTC` bởi `scripts/sync-context.mjs`_

| Khu vực | Số file | Trạng thái | Phân bổ chính |
| :--- | :---: | :--- | :--- |
| `apps/customer` | `0` | Khung rỗng | Chưa có file thực thi |
| `apps/management` | `0` | Khung rỗng | Chưa có file thực thi |
| `services/api` | `98` | Đang hoạt động | 3 file gốc, `alembic` (2), `alembic/versions` (5), `app` (2), `app/core` (10), +3 mục khác |
| `packages/` | `29` | Đang hoạt động | `api-client` (2), `api-client/src` (2), `api-client/tests` (1), `lhu-delivery-engine` (2), `lhu-delivery-engine/src` (7), +4 mục khác |
| `scripts/` | `1` | Đang hoạt động | 1 file gốc |
| `docs/` | `11` | Đang hoạt động | 10 file gốc, `modules` (1) |

**File code/script hiện có (tóm tắt gọn):**
- **services/api:** `services/api/.env.example`, `services/api/alembic/env.py`, `services/api/alembic/script.py.mako`, `services/api/alembic/versions/0001_init_audit_logs.py`, `services/api/alembic/versions/0002_auth_campuses_vendors.py`, `services/api/alembic/versions/0003_catalog_inventory_promotions.py` *(+92 file khác)*
- **packages:** `packages/api-client/package.json`, `packages/api-client/src/client.ts`, `packages/api-client/src/index.ts`, `packages/api-client/tests/client.test.ts`, `packages/api-client/tsconfig.json`, `packages/lhu-delivery-engine/package.json` *(+23 file khác)*
- **scripts:** `scripts/sync-context.mjs`
<!-- AUTO_SYNC:END -->

---

## 4. Tối đa 3 Thay đổi Gần nhất (Rolling Window — Xóa dòng cũ nhất khi thêm mới)

1. `2026-12-09`: Hoàn tất **T07** (chốt 100% Backend Phase 2) — API `blog` & `contact` chống spam, `ai_assistant` (FastMCP mini 6 tools + Guardrail 4 lớp & cách ly `vendor_dish_memory` ra `DRAFT`), `notifications`, migration `0005` & SDK `@lhu-mini-mart/api-client`; `ruff` 0 lỗi, `pytest` 17/17 pass, `alembic 0001↔0005` sạch, `tsc` 0 lỗi, Vitest 25/25 pass.
2. `2026-12-09`: Hoàn tất **T06** — API `allocation` (trạm A–F, đợt giao, shipper, khóa `AllocationSnapshot`), `orders` (đơn đa nguồn idempotent tách `vendor_orders` + snapshot hoa hồng + tem giấy 4 ô cấm PII + Hybrid confirm chống trùng), `deliveries` (mã `B482` CSPRNG + PIN + giỏ xe Shipper) & `payments` (SePay Sandbox webhook idempotent + COD + đối soát `95%/5%` chống chi trả 2 lần) + migration `0004`; `ruff` 0 lỗi, `pytest` 15/15 pass, `alembic` `0001↔0004` sạch.
3. `2026-12-09`: Hoàn tất **T05** — API `catalog` (seed 4 ngành cốt lõi + tiện ích mở, sản phẩm tách 2 nguồn `LHU_RETAIL`/`PARTNER_FOOD`, lọc túi tiền `<20k`/`20k–35k`), `inventory` (giữ/nhả/chốt tồn kho SKU & suất quán nguyên tử chống oversell, mở thêm suất không reset `sold_portions`) & `promotions` (mã cố định/% có trần giảm, kiểm tra xác minh LHU & giới hạn lượt dùng) + migration `0003`; `ruff` 0 lỗi, `pytest` 14/14 pass, `alembic` `0001↔0003` sạch.
