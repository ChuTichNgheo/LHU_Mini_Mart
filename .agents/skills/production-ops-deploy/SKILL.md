---
name: production-ops-deploy
description: >-
  Bản đồ điều hướng cho triển khai Production, Docker Compose, Caddy HTTPS, Nginx, cấu hình biến môi trường (.env),
  sao lưu/khôi phục PostgreSQL, kiểm tra rò rỉ secret và xử lý sự cố live. Kích hoạt khi deploy, cấu hình key/env,
  backup/restore DB, sửa lỗi container hoặc sự cố thanh toán/server thật.
---

# Miền Hạ tầng, Deploy & Vận hành Production (`production-ops-deploy`)

## 1. Mở đọc ngay khi đụng miền này (Reading Map)
- **Tài liệu bắt buộc:** `docs/RUNBOOK.md`, `deploy/README.md`.
- **Cấu hình triển khai:** `docker-compose.yml`, `deploy/caddy/Caddyfile`, `deploy/docker/`, `deploy/nginx/`, `deploy/.env.production.example`, `services/api/.env.example`.
- **Script sao lưu & kiểm tra bảo mật:** `scripts/backup/README.md`, `scripts/backup/audit_secrets.py`, `scripts/backup/backup.sh`, `scripts/backup/restore.sh`.

## 2. Quy chế Hỗ trợ `.env` An toàn cho Chủ sàn
1. **Được phép đọc** `.env` / `.env.local` / `deploy/.env.production` cục bộ khi chủ sàn cần kiểm tra biến nào còn thiếu, sai định dạng, hoặc cần hướng dẫn lấy key (SePay, Google OAuth, Telegram Bot, R2, Gemini).
2. **CẤM rò rỉ đầu ra:** Tuyệt đối không lặp lại nguyên văn chuỗi mật khẩu/API key vào `docs/`, code, commit hay log. Khi phản hồi chỉ ghi: *"biến X đã có giá trị (hợp lệ)"* hoặc *"biến Y đang trống — xem hướng dẫn lấy tại mục tương ứng"*.
3. Khi thêm biến môi trường mới vào code → bắt buộc bổ sung tên biến (giá trị mẫu rỗng/placeholder) vào `services/api/.env.example`, `deploy/.env.production.example` và hướng dẫn lấy vào `docs/RUNBOOK.md`.

## 3. Quy trình An toàn Trước & Sau Deploy
1. Chạy `python scripts/backup/audit_secrets.py` (phải báo `0` rò rỉ).
2. Nhắc chủ sàn sao lưu DB (`scripts/backup/`) trước mọi thao tác migration lớn hoặc thao tác hạ tầng có rủi ro.
3. Không bao giờ mở cổng `5432` (PostgreSQL) hay `6379` (Redis) ra internet công khai; `CORS_ORIGINS` phải khai báo domain cụ thể.
4. Nếu phát hiện lỗi sự cố thực tế mới (VD: webhook SePay, SSL, RAM/disk) → bổ sung cách xử lý gọn vào bảng cứu hỏa trong `docs/RUNBOOK.md`.
