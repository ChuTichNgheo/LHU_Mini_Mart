# MASTER_PLAN.md — Kế hoạch Tổng thể LHU Mini Mart

> Kế hoạch xây dựng **LHU Mini Mart** theo nguyên tắc **Contract-First + Modular Isolation** để nhiều task (và nhiều thành viên) có thể triển khai mà **không đụng file nhau**, vừa sẵn sàng **chạy thử nghiệm bán thật** vừa đạt **10/10 + 1đ cộng** theo [tieu-chi-cham-diem.md](tieu-chi-cham-diem.md).

---

## 1. Kiến trúc Phân lớp Tránh Đụng Code

```mermaid
flowchart TD
    P1["Phase 1: Khóa Hợp đồng Lõi<br/>packages/shared-types + lhu-delivery-engine"] --> P2["Phase 2: Backend API (FastAPI)<br/>Chia 4 nhóm module độc lập"]
    P1 --> P3["Phase 3: Customer PWA (Next.js)<br/>Shop Đa ngành + Blog SEO + AI Chat"]
    P1 --> P4["Phase 4: Management Web (React+Vite)<br/>Quán 2 nút + Bản đồ LHU + Admin/Shipper"]
    P2 --> P5["Phase 5: Tích hợp, Bảo mật, Sao lưu & Deploy .id.vn"]
    P3 --> P5
    P4 --> P5
    P5 --> P6["Phase 6: 20 Bài SEO, Index Google, Nhật ký AI & Vấn đáp"]
```

**Nguyên tắc cốt lõi:**
1. **Khóa Hợp đồng trước (`Phase 1`):** Toàn bộ kiểu dữ liệu (`shared-types`) và hàm nghiệp vụ lõi (`lhu-delivery-engine`) được chốt + test xanh trước. Sau mốc này, các nhánh **Backend (`Phase 2`)**, **Customer (`Phase 3`)** và **Management (`Phase 4`)** chạy song song không xung đột.
2. **Mỗi Task chỉ sở hữu 1 cụm thư mục riêng:** Xem ranh giới file cụ thể tại [TASKS.md](TASKS.md).
3. **1 Task = 1 Nhánh Git (`feat/Txx-...`) = 1 Cập nhật ghi đè `CONTEXT.md`:** Giúp lịch sử commit rải đều nhiều tuần (Tiêu chí 6) và dễ rollback nếu lỗi.

---

## 2. Lộ trình 6 Giai đoạn (Ánh xạ Trực tiếp Tiêu chí Chấm điểm)

| Giai đoạn | Mục tiêu chính | Tasks | Đáp ứng Tiêu chí | Cổng kiểm soát (Quality Gate) |
| :--- | :--- | :---: | :---: | :--- |
| **Phase 1 — Hợp đồng & Lõi tự viết** | Dựng `shared-types` & module lõi `lhu-delivery-engine` (phí `3k/+2k/+3k`, sức chứa giỏ xe, mã ngăn `B482`, 9 điểm `1–6, D, K, T`). | `T01–T02` | TC 4, TC 6 | 100% unit test pass; khóa API contract. |
| **Phase 2 — Backend Modular Monolith** | Dựng FastAPI + PostgreSQL + Redis, phân quyền RBAC 4 vai trò, bán lẻ SKU + suất quán, mã giảm giá, 2 cổng thanh toán thử (VietQR/SePay Sandbox + COD), Blog API, AI proxy. | `T03–T07` | TC 2, TC 8, +1đ | Pytest pass cho giữ suất, tách đơn, webhook idempotent, rate-limit. |
| **Phase 3 — Customer PWA (Load nhanh)** | Dựng Next.js App Router: trang chủ 4 ngành hàng (*Đồ ăn, Đồ ăn vặt, Nước uống, Đồ dùng học tập*), giỏ đa nguồn + mã giảm giá, checkout 2 cách, Blog SEO, Form liên hệ, nút Zalo/FB, Chatbot AI. | `T08–T10` | TC 1, 2, 4, 9, +1đ | Build xanh; `/sitemap.xml`, `/robots.txt`; PageSpeed Mobile $\ge 80$. |
| **Phase 4 — Quán Đơn giản & Bản đồ Admin** | Dựng React + Vite phân quyền: **Vendor UI** (2 nút lớn + khung tem giấy 4 ô không lộ MSSV), **Admin Map** (bản đồ 9 cơ sở LHU + marker quán/đơn + 2 lớp trạng thái), **Shipper & Đối soát 95/5**. | `T11–T13` | TC 1, TC 4 | Phân quyền 3 vai trò độc lập; 0 lỗi console/typecheck; không lộ MSSV. |
| **Phase 5 — Bảo mật, Sao lưu & Deploy** | Bật rate-limit/captcha, script `pg_dump`/`pg_restore` kiểm chứng khôi phục, deploy tên miền `.id.vn` + HTTPS, gắn Google Search Console & Analytics 4. | `T14–T15` | TC 4, 5, 8, 9 | HTTPS xanh; khôi phục DB thành công; 0 secret lọt lên Git. |
| **Phase 6 — 20 Bài SEO, PR & Bảo vệ** | Đăng & kiểm duyệt **20 bài SEO** (ảnh tự chụp/ghi nguồn) → index Google; gửi **PR mã nguồn mở**; hoàn thiện `LICENSES.md`, `ai-log.md` ($\ge 3$ lần/SV), luyện sửa tại chỗ 10 phút. | `T16–T18` | TC 3, 7, 10, 11, 12, +1đ | 20/20 bài index Google; đủ hồ sơ cá nhân cho từng thành viên. |

---

## 3. Quy tắc Đóng gói Cho Chạy Thật (Sau Đồ án)

- Hệ thống chạy mặc định ở chế độ **`SANDBOX`** (thanh toán giả lập, dữ liệu thử nghiệm) trong suốt quá trình học & chấm điểm.
- Chỉ chuyển sang chế độ **`LIVE`** sau khi hoàn tất khảo sát thực tế (nhập thông số trạm/giỏ xe/giờ vào module `allocation`) và thủ tục pháp lý theo Luật TMĐT `122/2025/QH15`, NĐ `248/2026/NĐ-CP`, Luật DLCN `91/2025/QH15`.
