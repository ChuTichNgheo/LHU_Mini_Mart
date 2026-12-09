# Giấy phép Mã nguồn mở & Ghi nguồn Tài nguyên (Tiêu chí 7)

> Dự án **LHU Mini Mart** cam kết sử dụng **100% phần mềm, thư viện mã nguồn mở và tài nguyên hợp pháp** — tuyệt đối không sử dụng bản bẻ khóa (*nulled*).

---

## 1. Framework & Thư viện Mã nguồn mở

| Thành phần | Công cụ / Thư viện | Mục đích sử dụng | Giấy phép | Nguồn chính thức |
| :--- | :--- | :--- | :---: | :--- |
| Customer PWA | Next.js | Web khách hàng SSR/SEO, PWA | MIT | https://github.com/vercel/next.js |
| UI Library | React | Giao diện người dùng & quản lý | MIT | https://github.com/facebook/react |
| Build Tool (Mgmt) | Vite | Build giao diện Quán / Shipper / Admin | MIT | https://github.com/vitejs/vite |
| Styling | Tailwind CSS | Thiết kế Responsive & Design Tokens | MIT | https://github.com/tailwindlabs/tailwindcss |
| Icons | Lucide Icons | Hệ thống biểu tượng SVG | ISC | https://github.com/lucide-icons/lucide |
| Campus Map | MapLibre GL JS (+ OpenStreetMap / OpenFreeMap) | Bản đồ nội bộ LHU ẩn POI (Admin) & SVG nhẹ (Customer) | BSD-3-Clause / ODbL | https://github.com/maplibre/maplibre-gl-js |
| Backend API | FastAPI | REST API Modular Monolith | MIT | https://github.com/fastapi/fastapi |
| Database | PostgreSQL | Lưu trữ dữ liệu giao dịch & kho | PostgreSQL License | https://www.postgresql.org/about/licence/ |
| Cache / Rate Limit | Redis *(hoặc Valkey)* | Giữ suất tạm, chặn brute-force | BSD-3-Clause | https://github.com/valkey-io/valkey |
| Font tiếng Việt | Be Vietnam Pro *(Google Fonts)* | Kiểu chữ hiển thị chuẩn dấu Việt | SIL OFL 1.1 | https://fonts.google.com/specimen/Be+Vietnam+Pro |
| Ngôn ngữ & Kiểm tra kiểu | TypeScript | Kiểm tra kiểu tĩnh strict cho Monorepo | Apache-2.0 | https://github.com/microsoft/TypeScript |
| Runtime Validation | Zod | Xác thực schema & suy diễn DTO dùng chung | MIT | https://github.com/colinhacks/zod |
| Unit Testing | Vitest | Chạy kiểm thử đơn vị cho packages & frontend | MIT | https://github.com/vitest-dev/vitest |
| ORM & Migration | SQLAlchemy 2.0 + Alembic + asyncpg | ORM bất đồng bộ, quản lý schema PostgreSQL | MIT / Apache-2.0 | https://github.com/sqlalchemy/sqlalchemy |
| Auth & Crypto (API) | pwdlib (Argon2id) + PyJWT | Băm mật khẩu an toàn & cấp/xác thực JWT | MIT | https://github.com/frankie567/pwdlib |
| Lint & Test (API) | Ruff + pytest + httpx | Kiểm tra chuẩn code & kiểm thử bất đồng bộ API | MIT / BSD-3-Clause | https://github.com/astral-sh/ruff |

*(Cập nhật bổ sung ngay mỗi khi nhóm cài thêm thư viện npm/pip mới.)*

---

## 2. Hình ảnh & Tài nguyên Nội dung

| STT | Tên ảnh / Nhóm ảnh | Vị trí dùng | Nguồn / Tác giả | Giấy phép |
| :---: | :--- | :--- | :--- | :---: |
| 1 | Ảnh món ăn, đồ dùng học tập, khuôn viên LHU | Trang sản phẩm & 20 bài Blog | Nhóm tự chụp tại LHU | Bản quyền nhóm |
| 2 | *(Điền thêm nếu dùng ảnh miễn phí Unsplash/Pexels)* | | | Unsplash / Pexels License |
