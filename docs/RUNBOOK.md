# Sổ tay Vận hành & Cứu hỏa Production (`docs/RUNBOOK.md`)

Tài liệu thực hành dành cho **Solo Founder** để cấu hình biến môi trường (`.env`), triển khai lên server thật, sao lưu/khôi phục dữ liệu và xử lý các sự cố hay gặp khi bán hàng thật.

> **Quy tắc bảo mật `.env`:**
> - AI **được phép đọc** `.env` cục bộ khi bạn nhờ kiểm tra thiếu/sai cấu hình, nhưng **KHÔNG BAO GIỜ** chép giá trị thật vào tài liệu, mã nguồn hay Git.
> - Tuyệt đối không chạy `git add .env` hay `git add deploy/.env.production`.

---

## 1. Hướng dẫn Lấy & Điền từng Biến Môi trường (`.env`)

Mẫu chuẩn nằm tại [services/api/.env.example](file:///d:/Projects/LHU%20Mini%20Mart/services/api/.env.example) (local) và [deploy/.env.production.example](file:///d:/Projects/LHU%20Mini%20Mart/deploy/.env.production.example) (production).

### A. Nhóm Bắt buộc để Web chạy được
| Biến | Cách lấy / tạo giá trị |
| :--- | :--- |
| `DOMAIN_ROOT` & `ACME_EMAIL` | Tên miền của bạn (VD: `lhuminimart.id.vn`) và email nhận thông báo chứng chỉ HTTPS Let's Encrypt. |
| `APP_ENV` & `APP_MODE` | Chạy thật trên VPS: `APP_ENV=production`, `APP_MODE=LIVE`. Chạy thử trên máy cá nhân: `development` / `SANDBOX`. |
| `POSTGRES_PASSWORD` | Tự đặt mật khẩu mạnh ≥ 20 ký tự (chữ hoa, thường, số, tránh ký tự `@:/?#` để không vỡ URL kết nối). |
| `JWT_SECRET` | Chạy lệnh tạo chuỗi ngẫu nhiên 64 ký tự: `openssl rand -hex 32` (hoặc PowerShell: `-join ((1..32) \| % { '{0:x2}' -f (Get-Random -Max 256) })`). |
| `CORS_ORIGINS` | Danh sách domain frontend được phép gọi API, ngăn cách bằng dấu phẩy (VD: `https://lhuminimart.id.vn,https://quanly.lhuminimart.id.vn`). Cấm để `*`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME` | Tài khoản **Super Admin** riêng (duy nhất 1 tài khoản `ADMIN` băm Argon2id, tự tạo/cập nhật idempotent khi API khởi động hoặc chạy `python scripts/seed_admin.py`). `ADMIN_PASSWORD` bắt buộc ≥ 8 ký tự gồm chữ hoa, thường, số và ký tự đặc biệt. |

### B. Thanh toán VietQR & SePay (Nhận tiền thật)
| Biến | Cách lấy |
| :--- | :--- |
| `VIETQR_BANK_BIN`, `VIETQR_BANK_CODE`, `VIETQR_ACCOUNT_NO`, `VIETQR_ACCOUNT_NAME` | Thông tin tài khoản ngân hàng nhận tiền của chủ sàn (VD: MB Bank có `BIN=970422`, `CODE=MB`). |
| `SEPAY_API_KEY` | Đăng nhập trang quản trị SePay → mục **API / Tích hợp** → tạo API Key. |
| `SEPAY_WEBHOOK_SECRET` | Khi cấu hình Webhook trên SePay trỏ về `https://api.<domain>/api/v1/payments/sepay/webhook`, đặt 1 chuỗi bí mật mạnh (tạo bằng `openssl rand -hex 24`) và điền **giống hệt nhau** ở cả SePay lẫn `.env`. |

### C. Đăng nhập Google 1 chạm (`GOOGLE_CLIENT_ID`)
1. Vào Google Cloud Console → **APIs & Services → Credentials → Create Credentials → OAuth client ID (Web application)**.
2. Thêm **Authorized JavaScript origins**: `https://<domain>` và `http://localhost:3000` (nếu test local).
3. Copy `Client ID` điền vào `GOOGLE_CLIENT_ID` (ở Backend) và biến tương ứng ở `apps/customer/.env`.

### D. Cảnh báo Chủ sàn qua Telegram (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`)
1. Nhắn tin cho `@BotFather` trên Telegram → gửi `/newbot` → đặt tên bot → lấy **`TELEGRAM_BOT_TOKEN`**.
2. Nhắn 1 tin bất kỳ cho bot vừa tạo (hoặc thêm bot vào nhóm vận hành).
3. Mở `https://api.telegram.org/bot<TOKEN>/getUpdates` trên trình duyệt → lấy số `"chat": {"id": ...}` điền vào **`TELEGRAM_CHAT_ID`**.
4. Vào **Admin → Dev Console** bấm **Test Telegram** để xác nhận nhận được tin.

### E. Lưu ảnh sản phẩm (`MEDIA_STORAGE_BACKEND` & Cloudflare R2)
- **Mặc định dễ nhất (0đ):** Giữ `MEDIA_STORAGE_BACKEND=local` (ảnh WebP lưu vào Docker volume trên VPS — nhớ backup volume cùng DB!).
- **Khi muốn tách lưu trữ sang Cloudflare R2:** Đổi `MEDIA_STORAGE_BACKEND=r2` → vào Cloudflare Dashboard → **R2 Object Storage** → tạo bucket, bật Public URL và tạo API Token (Read & Write) để điền 5 biến `R2_*`.

### F. AI Chatbot Toàn Web & Hạn mức Lượt gọi (`GEMINI_API_KEY`, `GEMINI_MODEL`)
- **Khóa chuẩn Google AI Studio (`AIza...` hoặc `AQ.`):** Vào Google AI Studio → **Get API Key** → điền vào `GEMINI_API_KEY` (gọi thẳng `generativelanguage.googleapis.com` qua header `x-goog-api-key`). Model mặc định: **`gemini-3.1-flash-lite`** (dự phòng `gemini-3.5-flash-lite`, `gemini-flash-lite-latest`, `gemini-flash-latest`). Hệ thống có **tự chữa lành**: cooldown tự động cho model bị `404`/`429`/`503`/timeout, timeout mỗi lượt 7s (tổng 15s), và tự dò `GET /v1beta/models` nếu toàn bộ model cấu hình bị ngừng phục vụ.
- **Điều chỉnh hạn mức lượt gọi AI (1 phút / 1 ngày):** Đăng nhập **Admin → Dev Console** → mục **Trợ lý AI Toàn Web & Hạn mức Lượt gọi** để bật/tắt AI, bấm **Test kết nối AI** 1 chạm, xem lượt đã dùng thực tế và điều chỉnh 4 mức trần (*Mỗi khách / 1 phút*, *Mỗi khách / 1 ngày*, *Toàn sàn / 1 phút*, *Toàn sàn / 1 ngày*) theo thời điểm mà không cần khởi động lại server.
- **Self-hosted (0đ trên máy mạnh):** Cài Ollama và điền `OLLAMA_BASE_URL`.

### G. SEO & Revalidate (`REVALIDATE_SECRET`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GSC_VERIFICATION`)
- `REVALIDATE_SECRET`: Tự tạo chuỗi ngẫu nhiên (`openssl rand -hex 24`), điền **giống nhau** ở `services/api` và `apps/customer` để khi Admin đăng bài Blog/sản phẩm, trang khách tự cập nhật cache ngay.
- `NEXT_PUBLIC_GA_ID` & `NEXT_PUBLIC_GSC_VERIFICATION`: Lấy từ Google Analytics 4 và Google Search Console (xem chi tiết tại [deploy/README.md](file:///d:/Projects/LHU%20Mini%20Mart/deploy/README.md)).

---

## 2. Quy trình Deploy & Cập nhật Production

Chi tiết cấu hình DNS, Docker Compose và Caddy Auto-HTTPS nằm tại [deploy/README.md](file:///d:/Projects/LHU%20Mini%20Mart/deploy/README.md).

**Checklist trước mỗi lần deploy bản mới:**
1. Chạy kiểm tra bí mật: `python scripts/backup/audit_secrets.py` (phải báo `0` rò rỉ).
2. Chạy backup DB trước khi chạy migration: xem mục 3 bên dưới.
3. Kéo code mới và build lại dịch vụ:
   ```bash
   git pull origin main
   docker compose --env-file deploy/.env.production up -d --build
   ```
4. Chạy migration DB (nếu có file mới trong `services/api/alembic/versions/`):
   ```bash
   docker compose --env-file deploy/.env.production exec api alembic upgrade head
   ```
   *(Khi API khởi động ngoài môi trường `test`, hệ thống tự tạo idempotent tài khoản Super Admin từ 3 biến `ADMIN_*` và tự seed đủ **9 cơ sở LHU mặc định** `1–6, D, K, T` nếu bảng `campuses` đang rỗng. Nếu cần khởi tạo lại trên DB trắng, Admin có thể bấm nút **Khởi tạo 9 cơ sở LHU** ngay trong modal **Tạo Quán** hoặc trang **Cơ sở & Trạm**.)*
5. Kiểm tra sức khỏe:
   ```bash
   curl https://api.<domain>/health
   ```

---

## 3. Sao lưu & Khôi phục Dữ liệu (Backup / Restore)

Script chuẩn nằm tại `scripts/backup/` (xem hướng dẫn chi tiết tại [scripts/backup/README.md](file:///d:/Projects/LHU%20Mini%20Mart/scripts/backup/README.md)):
- **Sao lưu DB (Linux/VPS):** `./scripts/backup/backup.sh` *(Windows local: `.\scripts\backup\backup.ps1`)*.
- **Khôi phục DB:** `./scripts/backup/restore.sh <duong_dan_file_backup>`.
- **Lịch khuyến nghị:** Chạy cron tự động mỗi đêm lúc `02:00` + copy bản nén sang ổ cloud riêng (Google Drive / Cloudflare R2), kèm sao lưu thư mục ảnh `uploads/` nếu dùng `MEDIA_STORAGE_BACKEND=local`.

---

## 4. Cứu hỏa 4 Sự cố Hay Gặp Khi Bán Hàng Thật

| Sự cố | Cách xử lý nhanh |
| :--- | :--- |
| **1. Khách đã chuyển khoản VietQR nhưng đơn chưa tự báo "Đã thanh toán"** | Mở **Admin → Dev Console → Webhook Logs** kiểm tra xem webhook SePay có về và có báo lỗi chữ ký/timeout không → nếu payload hợp lệ thì bấm **Replay Webhook** (cơ chế idempotent chống cộng trùng). Kiểm tra `SEPAY_WEBHOOK_SECRET` và đối chiếu sao kê ngân hàng. |
| **2. Quán quá 5 phút chưa bấm Nhận đơn** | Telegram Ops Bot sẽ bắn cảnh báo → gọi trực tiếp cho quán → nếu quán đồng ý làm, Admin dùng nút **Tiếp quản (`LHU_ASSISTED`)** ngay trên bản đồ / Order Inspector để xác nhận giúp quán. |
| **3. Sập container hoặc tràn RAM/ổ cứng trên VPS** | Chạy `docker compose ps` và `docker compose logs --tail=100 api` để xem lỗi; kiểm tra dung lượng đĩa `df -h`; khởi động lại dịch vụ bị treo bằng `docker compose restart <service>`. |
| **4. Lỡ lộ 1 API Key / Mật khẩu** | **Đổi (rotate) key đó ngay lập tức** trên trang nhà cung cấp (SePay / Google / Telegram / R2) → cập nhật `.env` mới → `docker compose up -d --force-recreate api`. Không chỉ xóa trong Git mà quên đổi key. |
