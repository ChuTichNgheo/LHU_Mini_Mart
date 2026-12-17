# AGENTS.md — Hiến pháp Kỹ thuật & Vận hành AI (LHU Mini Mart — Solo Founder Production)

Đây là **Hiến pháp toàn cục** cho mọi phiên làm việc với AI tại **LHU Mini Mart** (Sàn thương mại điện tử đa ngành bán hàng thật cho cộng đồng Đại học Lạc Hồng, vận hành lâu dài theo mô hình Solo Founder).

---

## 1. Định vị Sản phẩm & Kiến trúc Monorepo

- **3 Nguồn hàng thật trên 1 Backend Modular Monolith:**
  1. **Kho bán lẻ tự nhập (`LHU_RETAIL`):** Văn phòng phẩm/phòng thi, đồ ăn vặt, nước uống, tiện ích hằng ngày (quản lý SKU, biên lợi nhuận chính).
  2. **Quán đối tác quanh LHU (`PARTNER_FOOD`):** Bán theo đợt/suất, **0% đội giá**, **5% hoa hồng** đối soát cuối đợt.
  3. **Shop Sinh viên LHU (`STUDENT_SHOP`):** Admin duyệt hồ sơ Shop + duyệt từng sản phẩm (`PENDING_REVIEW → APPROVED`); hỗ trợ Trạm Ngăn A–F (`3k`) & tự giao sân trường (`CAMPUS_MEETUP`, `0đ`, xác nhận 2 chiều), hoa hồng linh hoạt `0–3%`.
- **Cấu trúc Monorepo:**
  - `apps/customer/` — Next.js App Router PWA (Storefront SEO/GEO + Student Seller Studio `/ban-hang`)
  - `apps/management/` — React + Vite Portal (`ADMIN` Command Center + `VENDOR` tối giản + `SHIPPER` 1 tay)
  - `services/api/` — FastAPI + SQLAlchemy Async + PostgreSQL + Redis + Alembic + FastMCP
  - `packages/` — `lhu-delivery-engine`, `shared-types`, `api-client`
  - `deploy/`, `scripts/`, `docs/`, `.agents/`

---

## 2. Quy tắc Bất biến (Cấm vi phạm trong mọi hoàn cảnh)

1. **Toàn quyền Full-Stack có kiểm chứng:** Chủ động thiết kế và sửa xuyên suốt `services/api` → `packages/shared-types` → `packages/api-client` → Frontend để tính năng chạy thật end-to-end; bắt buộc chạy test/build xanh trước khi báo xong.
2. **Quy chế `.env` & Bảo mật (Thân thiện người mới, chặt đầu ra):**
   - AI **được phép đọc** `.env` / `.env.local` khi chủ sàn nhờ kiểm tra thiếu/sai cấu hình hoặc hướng dẫn lấy key.
   - **CẤM TUYỆT ĐỐI** chép giá trị bí mật thật (API key, mật khẩu DB, JWT secret, webhook secret) vào tài liệu `docs/`, mã nguồn, log hay commit lên Git. Khi phản hồi chỉ báo trạng thái (*đã có / đang trống / sai định dạng*).
3. **Bất biến Nghiệp vụ & Tài chính:** Tách 2 lớp trạng thái (`campus_status` vs `vendor_status`); lưu snapshot `commission_rate_snapshot` & `allocation_snapshots`; idempotency bắt buộc cho tạo đơn, webhook thanh toán và chi trả đối soát; không reset `sold_portions` khi mở thêm suất; AI chụp ảnh menu chỉ ra bản nháp `DRAFT`.
4. **Privacy-by-Design (Luật 91/2025/QH15):** Tuyệt đối không lộ MSSV, họ tên đầy đủ hay SĐT lên tem giấy/tem nhiệt dán túi hoặc ảnh giao dự phòng.
5. **Chuẩn Thương mại Thật (Chống "Mùi Web AI" & Cấm ngôn ngữ đồ án):** Không bao giờ đưa chữ `Plugin A`, `Plugin C`, `MVP`, `SANDBOX`, `Thanh toán thử`, `Tiêu chí` lên giao diện khách hàng; giữ Core Web Vitals xanh (`LCP < 2.5s`, `INP < 200ms`, `CLS < 0.1`).

---

## 3. Tự động Nhận biết Lưu / Sửa / Xóa Hồ sơ (Bảng Tác động Bắt buộc)

Mỗi khi **lên kế hoạch** xây mới, thay đổi hoặc bỏ tính năng, AI **phải tự đối chiếu bảng dưới** và liệt kê mục **"Hồ sơ sẽ tự cập nhật / dọn dẹp"** ngay cuối kế hoạch — sau khi code & test xong thì **tự thực hiện luôn** (không để chủ sàn phải nhớ):

| Khi có thay đổi về... | Tự động Cập nhật / Tạo | Tự động Xóa / Không làm |
| :--- | :--- | :--- |
| **Bảng DB / Cột / Migration** | Tạo Alembic mới + cập nhật `docs/database-erd.md` | Không sửa file migration cũ đã chạy Production |
| **Luật giá, phí ship, hoa hồng, đơn, kiểm duyệt** | Cập nhật `docs/business-rules.md` | Xóa mô tả luật cũ ngay tại chỗ (không ghi chú "cũ/mới") |
| **Bối cảnh thực địa LHU** *(VD: quy định KTX, khung giờ học, mùa vụ)* | Cập nhật `docs/DOMAIN_CONTEXT.md` | **Không nhồi danh sách dài** (như 200 số phòng KTX, menu chi tiết) vào `.md` → đưa vào file seed/JSON hoặc Database |
| **Thêm / Xóa Module code** | Cập nhật `docs/modules/README.md` + kiểm tra đường dẫn trong `.agents/skills/` | Xóa dòng module cũ đã bỏ khỏi bảng |
| **Thiết kế UI / Màu / Font / Component lõi** | Cập nhật `docs/ux-ui-spec.md` | Không để hướng dẫn UI lỗi thời tồn tại song song |
| **Deploy / Biến `.env` mới / Xử lý sự cố** | Cập nhật `.env.example`, `deploy/.env.production.example`, `docs/RUNBOOK.md` | Cấm ghi giá trị bí mật thật vào bất kỳ file nào |
| **Quyết định kiến trúc lớn** *(chọn dịch vụ, đổi mô hình)* | Tạo 1 file ngắn (~25–40 dòng) trong `docs/adr/` | Không viết ADR cho thay đổi nhỏ |
| **Hoàn tất Milestone / Công việc** | Ghi đè `docs/CONTEXT.md` (≤ 150 dòng, tối đa 3 thay đổi gần nhất), cập nhật `docs/TASKS.md`, chạy `node scripts/check-ai-env.mjs` | **CẤM tạo file tóm tắt rác** (`SUMMARY*.md`, `NOTES*.md`, `*_OLD.md`) |

---

## 4. Chỉ mục Điều hướng Tài liệu & 7 Skill

- **Luôn đọc đầu phiên:** `docs/CONTEXT.md` (và `docs/TASKS.md` khi chọn việc tiếp theo).
- **Kích hoạt đúng Skill trong `.agents/skills/` theo phần việc:**
  - `execute-task` — Lên kế hoạch (kèm Impact Check), code full-stack và chốt hồ sơ.
  - `context-hygiene` — Dọn doc drift, nạp bối cảnh mới, viết ADR, giữ `CONTEXT.md` ≤ 150 dòng.
  - `domain-commerce-finance` — Giỏ hàng, đơn hàng, phí ship (`lhu-delivery-engine`), coupon, VietQR/SePay, đối soát.
  - `domain-marketplace-ops` — Quán đối tác, Shop SV (`STUDENT_SHOP`), kiểm duyệt, 9 cơ sở, MapLibre, SSE, tem nhiệt, Shipper/Vendor.
  - `frontend-storefront-seo` — `apps/customer`, Design System, SEO/GEO, Blog, PWA, Core Web Vitals.
  - `backend-api-contracts` — `services/api`, SQLAlchemy/Alembic, Auth/RBAC, đồng bộ `shared-types` & `api-client`.
  - `production-ops-deploy` — `deploy/`, Docker/Caddy, hỗ trợ điền `.env`, backup/restore, cứu hỏa live.
