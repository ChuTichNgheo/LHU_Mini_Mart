# CONTEXT.md — Trạng thái Sống của Dự án LHU Mini Mart

> **QUY TẮC BẮT BUỘC (GHI ĐÈ TẠI CHỖ):**
> File này là ảnh chụp trạng thái hiện tại duy nhất (giới hạn **≤ 150 dòng**). Sau mỗi lần thêm/sửa/xóa code hoặc chốt thiết kế, **GHI ĐÈ trực tiếp** nội dung cũ — tuyệt đối **KHÔNG nối dài lịch sử** (lịch sử đầy đủ nằm ở Git).

---

## 1. Trạng thái Hiện tại (Current State)

- **Giai đoạn đang chạy:** `Hoàn tất Phase 1 (T01 & T02)` → **Sẵn sàng bước vào `Phase 2–4` (có thể chạy song song Backend `T03`, Customer `T08`, Management `T11`)**
- **Bước tiếp theo:** Thực hiện **`T03`** (`services/api` — Khung FastAPI Core, PostgreSQL, Alembic, Redis, RBAC & Rate-Limit) hoặc **`T08`** / **`T11`** theo [docs/TASKS.md](TASKS.md).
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
_Tự động đồng bộ lúc: `2026-12-08 15:22 UTC` bởi `scripts/sync-context.mjs`_

| Khu vực | Số file | Trạng thái | Phân bổ chính |
| :--- | :---: | :--- | :--- |
| `apps/customer` | `0` | Khung rỗng | Chưa có file thực thi |
| `apps/management` | `0` | Khung rỗng | Chưa có file thực thi |
| `services/api` | `0` | Khung rỗng | Chưa có file thực thi |
| `packages/` | `24` | Đang hoạt động | `lhu-delivery-engine` (2), `lhu-delivery-engine/src` (7), `lhu-delivery-engine/tests` (2), `shared-types` (2), `shared-types/src` (10), +1 mục khác |
| `scripts/` | `1` | Đang hoạt động | 1 file gốc |
| `docs/` | `11` | Đang hoạt động | 10 file gốc, `modules` (1) |

**File code/script hiện có (tóm tắt gọn):**
- **packages:** `packages/lhu-delivery-engine/package.json`, `packages/lhu-delivery-engine/src/constants.ts`, `packages/lhu-delivery-engine/src/index.ts`, `packages/lhu-delivery-engine/src/plugin-a/basket-capacity.ts`, `packages/lhu-delivery-engine/src/plugin-a/campus-validator.ts`, `packages/lhu-delivery-engine/src/plugin-a/pickup-locker.ts` *(+18 file khác)*
- **scripts:** `scripts/sync-context.mjs`
<!-- AUTO_SYNC:END -->

---

## 4. Tối đa 3 Thay đổi Gần nhất (Rolling Window — Xóa dòng cũ nhất khi thêm mới)

1. `2026-12-08`: Hoàn tất **T02** — 2 Plugin tự viết `@lhu-mini-mart/lhu-delivery-engine` (Plugin A: 9 điểm LHU, 2 lớp trạng thái, phí ship `3k/+2k/+3k` & `EXPRESS` ceil, giỏ xe 85%/100%, mã `A-F` CSPRNG chống trùng & Tem giấy 4 ô; Plugin C: Smart Combo đa ngành; 14/14 tests pass, 0 vulnerabilities).
2. `2026-12-08`: Hoàn tất **T01** — Khởi tạo Monorepo (`npm workspaces`) & `@lhu-mini-mart/shared-types` (9 module Zod v4 + TS strict, khóa Privacy-by-Design tem giấy & Guardrail `DRAFT`, 9/9 unit tests pass, `tsc --noEmit` 0 lỗi, `npm audit` 0 lỗ hổng).
3. `2026-12-08`: Hoàn tất Phiên 3, 4 & 5 Co-Design (Vendor 2 tab + AI chụp menu, Admin Map-First dùng MapLibre GL JS ẩn POI + link Google Maps 0đ, Shipper 3 bước, danh mục tiện ích sinh viên mở + 4×5 bài SEO, chuẩn code tối ưu & bảo mật production).
