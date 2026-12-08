# TASKS.md — Bảng Chia Task Chống Đụng Code (File-Ownership Lock)

> **CÁCH DÙNG KHI LÀM VIỆC VỚI AI:**
> 1. Mỗi phiên chỉ giao **1 Task ID** (VD: *"Thực hiện task T02"*).
> 2. AI **CHỈ ĐƯỢC SỬA** các đường dẫn ghi ở cột **Phạm vi file (`Allowed Paths`)** của Task đó.
> 3. Nếu phát hiện cần sửa file ngoài phạm vi (như `shared-types`), phải dừng báo hoặc cập nhật task trước — **không sửa chéo gây hỏng module khác**.
> 4. Xong Task → cập nhật trạng thái (`TODO` → `DONE`) ngay tại bảng này và ghi đè [CONTEXT.md](CONTEXT.md).

---

## Phase 1 — Khóa Hợp đồng & Module Lõi Tự viết *(Làm tuần tự đầu tiên)*

| ID | Tên Task | Phụ thuộc | Phạm vi file (`Allowed Paths`) | Tiêu chí hoàn thành (`DoD`) | Trạng thái |
| :---: | :--- | :---: | :--- | :--- | :---: |
| **T01** | Khởi tạo Monorepo & Shared Types | — | `package.json`, `packages/shared-types/**` | Định nghĩa đầy đủ enums & DTOs (4 vai trò, 2 nguồn hàng, 9 cơ sở `1-6/D/K/T`, trạng thái 2 lớp, đơn đa nguồn, mã giảm giá, Blog). `tsc --noEmit` đạt 0 lỗi. | `DONE` |
| **T02** | 2 Plugin tự viết: Delivery/Locker (A) & Smart Combo (C) (TC 4) | `T01` | `packages/lhu-delivery-engine/**` | Viết & test 100% pass: phí ship `3k/+2k/+3k` & Giao liền, sức chứa giỏ xe, mã 4 ký tự ngăn `A-F`, validate 9 điểm `1-6/D/K/T`, và bộ gợi ý combo đa ngành theo túi tiền (`<20k`, `20k-35k`, `phòng thi`). | `TODO` |

---

## Phase 2 — Backend API Modular Monolith *(Chạy song song được với Phase 3 & 4 sau T02)*

| ID | Tên Task | Phụ thuộc | Phạm vi file (`Allowed Paths`) | Tiêu chí hoàn thành (`DoD`) | Trạng thái |
| :---: | :--- | :---: | :--- | :--- | :---: |
| **T03** | Khung FastAPI Core, PostgreSQL & Alembic | `T01` | `services/api/pyproject.toml`, `services/api/.env.example`, `services/api/app/main.py`, `services/api/app/core/**`, `services/api/alembic/**` | API khởi động `/health`, kết nối PostgreSQL/Redis, migration chạy sạch, RBAC middleware & rate-limiter sẵn sàng. | `TODO` |
| **T04** | API Auth, Campuses (9 điểm) & Vendors | `T03` | `services/api/app/modules/{auth,campuses,vendors}/**` | Đăng nhập Google OAuth + email/mật khẩu mạnh, chống brute-force; CRUD 9 cơ sở & phòng hợp lệ; Hybrid vendor confirm + compliance. | `TODO` |
| **T05** | API Catalog (4 ngành), Inventory & Promotions | `T03` | `services/api/app/modules/{catalog,inventory,promotions}/**` | Hỗ trợ 2 nguồn (*Kho bán lẻ SKU: VPP, snack, nước* vs *Suất quán theo đợt*), giữ chỗ tạm chống oversell, áp mã giảm giá. | `TODO` |
| **T06** | API Orders, Payments (2 cách), Deliveries & Allocation | `T02, T04, T05` | `services/api/app/modules/{orders,payments,deliveries,allocation}/**` | Giỏ đa nguồn tách `vendor_orders`, 2 phương thức thử (*VietQR/SePay Sandbox webhook idempotent* + *COD*), sinh mã `B482`, đối soát `95%/5%` chống trả trùng, snapshot allocation. | `TODO` |
| **T07** | API Blog SEO, Contact, FastMCP AI & Chụp ảnh Menu Quán | `T03` | `services/api/app/modules/{blog,ai_assistant,notifications}/**`, `packages/api-client/**` | CRUD Blog (chuyên mục, tìm kiếm, bài liên quan), form liên hệ chống spam, **FastMCP Server mini + Guardrail 4 lớp** (tư vấn combo khách + Gemini Vision/Pillow cắt ảnh & tra `vendor_dish_memory` ra bản nháp cho quán), sinh `api-client`. | `TODO` |

---

## Phase 3 — Customer PWA Load Nhanh (`apps/customer`) *(Độc lập với Phase 4)*

| ID | Tên Task | Phụ thuộc | Phạm vi file (`Allowed Paths`) | Tiêu chí hoàn thành (`DoD`) | Trạng thái |
| :---: | :--- | :---: | :--- | :--- | :---: |
| **T08** | Khung Next.js PWA, Design System & SEO Core | `T01, T02` | `apps/customer/{package.json,next.config.*,public/**}`, `apps/customer/src/{app/**,components/**}`, `apps/customer/src/features/auth/**` | Responsive Mobile-First, PWA manifest, `/sitemap.xml`, `/robots.txt`, gắn GA4 & Google Search Console meta, `next build` 0 lỗi. | `TODO` |
| **T09** | Luồng Mua hàng 4 Chạm (Hướng 2 GS25/7-Eleven + 4 Thanh đầu trang) | `T08` | `apps/customer/src/features/{products,cart,checkout,orders}/**` | 4 nhóm hàng phân màu rõ ràng, thanh đếm ngược khóa chuyến, thanh lọc túi tiền (`<20k`/`20k–35k`/`Cứu đói`), nút gấp `Sắp vào phòng thi`, nút `Đặt lại đơn quen`, Plugin C combo, mã giảm giá, 2 cách thanh toán thử, thẻ mã `B482`. | `TODO` |
| **T10** | Blog SEO, Bản đồ Mini, Liên hệ Zalo/FB & AI Chat | `T08` | `apps/customer/src/features/{blog,contact,ai-assistant,campus-map}/**` | Blog có chuyên mục/tìm kiếm/bài liên quan (SSR), bản đồ mini chọn 9 cơ sở, form liên hệ + nút nổi Zalo/FB, widget Chatbot AI tư vấn món & đồ dùng. | `TODO` |

---

## Phase 4 — Giao diện Quán Đơn giản & Quản lý Bản đồ Riêng (`apps/management`)

| ID | Tên Task | Phụ thuộc | Phạm vi file (`Allowed Paths`) | Tiêu chí hoàn thành (`DoD`) | Trạng thái |
| :---: | :--- | :---: | :--- | :--- | :---: |
| **T11** | Khung Management RBAC & Giao diện Quán (2 nút + Tem giấy + AI Chụp Menu) | `T01, T02` | `apps/management/{package.json,vite.config.*,index.html}`, `apps/management/src/{main.tsx,App.tsx,components/**}`, `apps/management/src/features/vendor-portal/**` | Role `VENDOR` mở 1 cột chữ to, 2 nút lớn (`Nhận đơn`/`Đã xong`), khung tem giấy 4 ô (không lộ MSSV), và màn hình chụp ảnh menu → duyệt bản nháp `DRAFT` chỉnh nhanh `±5k` mới mở bán. | `TODO` |
| **T12** | Bản đồ Riêng LHU (9 điểm) & Cấu hình Phân bổ Động | `T11` | `apps/management/src/features/{campus-map,dashboard,allocation}/**` | Bản đồ SVG/Leaflet nhẹ: 9 điểm (`1-6/D/K/T`), Vùng A/B vs điểm khóa, 3 chế độ lọc (Admin / Quán / Shipper), badge số đơn + trạng thái 2 lớp; trang chỉnh tham số động. | `TODO` |
| **T13** | Shipper Phân ngăn A-F, Kho SKU, Mã giảm giá & Đối soát | `T11` | `apps/management/src/features/{shipper-portal,deliveries,inventory,vendors,promotions,finance}/**` | Màn hình Shipper kiểm 4 tiêu chuẩn + thanh sức chứa giỏ xe + phân ngăn `A-F`; quản lý kho đồ dùng học tập/snack; duyệt đối soát `95%/5%` chống trả trùng. | `TODO` |

---

## Phase 5 — Tích hợp, Bảo mật, Sao lưu & Triển khai `.id.vn`

| ID | Tên Task | Phụ thuộc | Phạm vi file (`Allowed Paths`) | Tiêu chí hoàn thành (`DoD`) | Trạng thái |
| :---: | :--- | :---: | :--- | :--- | :---: |
| **T14** | Bảo mật, Rate-Limit, Captcha & Script Sao lưu DB (TC 8) | `T06, T07` | `scripts/backup/**`, `services/api/app/core/security.*` | Script `pg_dump` + kiểm chứng `pg_restore` thành công; kiểm thử chặn brute-force đăng nhập; rà soát 0 secret lọt Git. | `TODO` |
| **T15** | Deploy Tên miền `.id.vn`, HTTPS & Tối ưu PageSpeed (TC 5, 9) | `T09, T10, T12, T13, T14` | `docker-compose.yml`, `deploy/**` | Chạy online trên tên miền `.id.vn` có HTTPS, kết nối thành công Google Search Console & Analytics, đo PageSpeed Mobile $\ge 50$ (mục tiêu $\ge 80$). | `TODO` |

---

## Phase 6 — Nội dung 20 Bài SEO, Điểm cộng & Hoàn thiện Vấn đáp

| ID | Tên Task | Phụ thuộc | Phạm vi file (`Allowed Paths`) | Tiêu chí hoàn thành (`DoD`) | Trạng thái |
| :---: | :--- | :---: | :--- | :--- | :---: |
| **T16** | Xuất bản & Index 20 Bài viết Chuẩn SEO (TC 3) | `T15` | `content/blog/**` *(hoặc seed DB)*, `docs/LICENSES.md` | 20 bài thực tế gắn LHU đã kiểm chứng thông tin, ảnh tự chụp/ghi nguồn rõ, submit & xác nhận index trên Google Search Console. | `TODO` |
| **T17** | Gửi Pull Request Mã nguồn mở & Hoàn thiện Hồ sơ (TC 7, 10, +1đ) | `T15` | `docs/LICENSES.md`, `docs/ai-log.md`, `README.md` | Có link PR gửi dự án mã nguồn mở (buổi 8); đủ danh sách giấy phép; đủ $\ge 3$ lần nhật ký AI cho từng thành viên. | `TODO` |
| **T18** | Slide Vấn đáp & Diễn tập Sửa tại chỗ 10 phút (TC 11, 12) | `T16, T17` | `docs/presentation-outline.md` | Slide phân rõ phần phụ trách từng thành viên; mỗi bạn tự thực hành sửa 1 chi tiết nhỏ + commit/push & giải thích được trong $\le 10$ phút. | `TODO` |
