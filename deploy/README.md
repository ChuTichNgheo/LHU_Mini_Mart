# Hướng dẫn Triển khai Tên miền `.id.vn`, HTTPS & Tối ưu PageSpeed (`deploy/`)

> Đáp ứng **Tiêu chí 5 (Tên miền & HTTPS)**, **Tiêu chí 8 (Sao lưu/Bảo mật)** và **Tiêu chí 9 (SEO & PageSpeed Mobile $\ge 50$, mục tiêu $\ge 80$)**.

---

## 1. Phương án A (Khuyến nghị): 1 VPS Linux + Docker Compose + Caddy Auto-HTTPS

### Bước 1 — Trỏ bản ghi DNS cho tên miền `.id.vn`
Tại trang quản trị DNS của nhà cung cấp tên miền `.id.vn` (hoặc Cloudflare DNS chế độ *DNS Only* khi để Caddy tự cấp SSL), tạo 4 bản ghi `A` trỏ về địa chỉ IPv4 của VPS:

| Loại | Tên (Host) | Giá trị | Công dụng |
| :---: | :--- | :--- | :--- |
| `A` | `@` | `<IP_VPS>` | Customer PWA (`https://lhuminimart.id.vn`) |
| `A` | `www` | `<IP_VPS>` | Redirect 301 sang root domain (chuẩn SEO) |
| `A` | `quanly` | `<IP_VPS>` | Management Portal (`https://quanly.lhuminimart.id.vn`) |
| `A` | `api` | `<IP_VPS>` | Backend FastAPI (`https://api.lhuminimart.id.vn`) |

Mở tường lửa VPS chỉ cho phép các cổng `22` (SSH), `80` (HTTP) và `443` (HTTPS/HTTP3). **Tuyệt đối không mở cổng `5432` (PostgreSQL) hay `6379` (Redis) ra ngoài internet.**

### Bước 2 — Cấu hình biến môi trường Production
```bash
git clone <repo-url> /opt/lhu-mini-mart
cd /opt/lhu-mini-mart
cp deploy/.env.production.example deploy/.env.production

# Sinh JWT_SECRET ngẫu nhiên 64 ký tự hex
openssl rand -hex 32
# Mở deploy/.env.production để điền DOMAIN_ROOT, POSTGRES_PASSWORD, JWT_SECRET, GA4, GSC...
nano deploy/.env.production
```

### Bước 3 — Khởi chạy toàn bộ hệ thống & tự động cấp HTTPS
```bash
docker compose --env-file deploy/.env.production up -d --build
docker compose ps
```
Caddy sẽ tự động xác thực ACME Let's Encrypt và bật HTTPS cho cả 3 tên miền trong 15–30 giây.

### Bước 4 — Kiểm tra nhanh sau khi Deploy
```bash
curl -I https://lhuminimart.id.vn
curl -I https://quanly.lhuminimart.id.vn
curl https://api.lhuminimart.id.vn/health
curl https://lhuminimart.id.vn/sitemap.xml
curl https://lhuminimart.id.vn/robots.txt
```

---

## 2. Kết nối Google Search Console (GSC) & Google Analytics 4 (GA4)

1. **Google Search Console:**
   - Thêm tài sản `URL prefix` là `https://<domain>`.
   - Chọn phương thức xác minh **HTML tag**, lấy giá trị `content="..."` điền vào `NEXT_PUBLIC_GSC_VERIFICATION` trong `deploy/.env.production`.
   - Rebuild container `customer`: `docker compose --env-file deploy/.env.production up -d --build customer`.
   - Bấm **Verify** trên GSC, sau đó vào mục **Sitemaps** gửi `sitemap.xml`.
2. **Google Analytics 4:**
   - Tạo Data Stream Web trên GA4, lấy mã `G-XXXXXXXXXX` điền vào `NEXT_PUBLIC_GA_ID` và rebuild `customer`.
   - Mở trang chủ ở tab ẩn danh và xác nhận có người dùng trong báo cáo **Realtime** của GA4.

---

## 3. Tối ưu & Kiểm chứng PageSpeed Mobile ($\ge 80$)

Các tối ưu đã tích hợp sẵn trong kiến trúc LHU Mini Mart:
- `apps/customer` tách biệt hoàn toàn với `apps/management` (không kéo MapLibre/Recharts sang trang khách).
- `apps/customer/next.config.ts` bật `output: "standalone"`, `compress: true`, ảnh `avif/webp`, font `Be Vietnam Pro` dùng `display: "swap"`.
- `deploy/caddy/Caddyfile` bật nén `zstd` + `gzip` và `Cache-Control: public, max-age=31536000, immutable` cho `/_next/static/*`.
- Kiểm thử tại: `https://pagespeed.web.dev/` (chọn tab **Mobile**, mục tiêu $\ge 80$, ngưỡng đạt đồ án $\ge 50$).

---

## 4. Phương án B (Dự phòng miễn phí): Hybrid Cloud (Vercel + Render/VPS)

Nếu nhóm chưa thuê VPS riêng:
- **`apps/customer`:** Deploy lên Vercel (Root Directory: `apps/customer`, thiết lập `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GSC_VERIFICATION`), gắn tên miền `@` và `www`.
- **`apps/management`:** Deploy lên Cloudflare Pages hoặc Vercel (Root Directory: `apps/management`, Build: `npm run build`, Output: `dist`), gắn subdomain `quanly`.
- **`services/api` + PostgreSQL + Redis:** Deploy bằng `deploy/docker/api.Dockerfile` lên Render / Railway / Fly.io, gắn subdomain `api`.
