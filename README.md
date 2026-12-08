# LHU Mini Mart

Nền tảng **Siêu thị Mini Đa ngành & Kết nối Quán ăn** (100% mã nguồn mở) phục vụ cộng đồng **Trường Đại học Lạc Hồng (LHU)** — cung cấp **Đồ ăn, Đồ ăn vặt, Nước uống và Đồ dùng học tập** với trải nghiệm tối ưu theo 3 giao diện chuyên biệt (**Khách hàng siêu nhanh · Quán đối tác siêu đơn giản · Quản lý có Bản đồ LHU riêng**).

---

## 1. Stack Công nghệ (100% Mã nguồn mở)

- **Customer PWA (`apps/customer`):** Next.js (App Router) + TypeScript + Tailwind CSS (SSR chuẩn SEO, PageSpeed Mobile cao, `/sitemap.xml`, `/robots.txt`, Blog 20 bài, Chatbot AI, Zalo/FB).
- **Management Web (`apps/management`):** React + Vite + TypeScript + Tailwind CSS — 1 hệ thống phân quyền RBAC tách trải nghiệm: **Giao diện Quán đối tác (2 nút lớn + tem giấy)**, **Shipper**, và **Admin (có Bản đồ riêng 9 cơ sở LHU)**.
- **Backend (`services/api`):** Python FastAPI + PostgreSQL + Redis (Modular Monolith, Rate Limiting, Argon2/Bcrypt, VietQR/SePay Sandbox + COD, AI Assistant proxy).
- **Custom Module tự viết (`packages/lhu-delivery-engine`):** Thư viện lõi tính phí ship 2 cấp độ (`3k/+2k/+3k`), kiểm tra 9 cơ sở & sức chứa giỏ xe, sinh mã nhận hàng 4 ký tự phân ngăn `A–F`.

---

## 2. Tài liệu & Môi trường Làm việc AI (`docs/` & `.agents/`)

- [AGENTS.md](AGENTS.md) — Quy tắc Monorepo, khóa phạm vi Task & hướng dẫn cho AI Agents.
- [docs/CONTEXT.md](docs/CONTEXT.md) — **Trạng thái sống duy nhất** (tự động cập nhật ghi đè bởi `scripts/sync-context.mjs`, luôn gọn $\le 150$ dòng).
- [docs/MASTER_PLAN.md](docs/MASTER_PLAN.md) — **Kế hoạch tổng thể 6 giai đoạn** (Contract-First).
- [docs/TASKS.md](docs/TASKS.md) — **Bảng chia 18 Task (`T01–T18`)** khóa `Allowed Paths` chống đụng code.
- [.agents/hooks.json](.agents/hooks.json) — Hook tự động nạp nhắc ngữ cảnh khi mở phiên và tự đồng bộ `docs/CONTEXT.md` sau mỗi lần thêm/sửa/xóa file.
- [docs/tieu-chi-cham-diem.md](docs/tieu-chi-cham-diem.md) — Bảng tiêu chí chấm điểm môn học (10đ + 1đ cộng) & ánh xạ sang mã nguồn mở.
- [docs/architecture.md](docs/architecture.md) — Kiến trúc 2 App / 3 Giao diện, Bản đồ LHU riêng & bảo mật.
- [docs/business-rules.md](docs/business-rules.md) — Luật nghiệp vụ cho Bán lẻ đa ngành + Quán đối tác.
- [docs/database-erd.md](docs/database-erd.md) — Thiết kế cơ sở dữ liệu PostgreSQL (ERD).
- [docs/ux-ui-spec.md](docs/ux-ui-spec.md) — Đặc tả UX/UI & Design System.
- [docs/LICENSES.md](docs/LICENSES.md) — Bảng kê giấy phép thư viện mã nguồn mở & nguồn hình ảnh.
- [docs/ai-log.md](docs/ai-log.md) — Nhật ký sử dụng AI có trách nhiệm.
- [docs/modules/README.md](docs/modules/README.md) — Bản đồ ánh xạ từng module Frontend ↔ Backend.

---

## 3. Trạng thái Dự án

| Hạng mục | Trạng thái | Ghi chú |
| :--- | :---: | :--- |
| **Chốt stack mã nguồn mở thay WordPress** | Đã chốt | Giảng viên cho phép dùng stack mã nguồn mở hiện đại đủ tiêu chí. |
| **Phạm vi sản phẩm mở rộng** | Đã chốt | Đồ ăn (quán đối tác) + Đồ ăn vặt, Nước uống, Đồ dùng học tập (kho LHU). |
| **Tài liệu & cấu trúc Monorepo** | Hoàn tất khung | Đã có `README.md`, `LICENSE`, `.gitignore`, `docs/`, `packages/lhu-delivery-engine/`. |
| **Lập trình MVP & Triển khai `.id.vn`** | Sẵn sàng bắt đầu | Triển khai từng bước theo lộ trình trong `docs/tieu-chi-cham-diem.md`. |
