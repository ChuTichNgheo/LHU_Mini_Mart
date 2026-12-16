# Hướng dẫn Sao lưu, Khôi phục PostgreSQL & Rà soát Secret (`scripts/backup/`)

> Đáp ứng **Tiêu chí 8 (Bảo mật & Sao lưu)** và **Tiêu chí 6 (Không lộ secret lên Git)**.

## 1. Sao lưu Cơ sở dữ liệu (`pg_dump`)

- **Trên VPS Linux / Docker Compose:**
  ```bash
  # Cách 1: Qua container postgres trong docker-compose.yml
  DOCKER_PG_SERVICE=postgres ./scripts/backup/backup.sh

  # Cách 2: Trực tiếp qua biến môi trường DATABASE_URL
  export DATABASE_URL="postgresql://user:pass@host:5432/lhu_mini_mart"
  ./scripts/backup/backup.sh
  ```
- **Trên Windows PowerShell:**
  ```powershell
  .\scripts\backup\backup.ps1 -DockerService postgres
  ```
- Bản sao lưu được nén chuẩn `pg_dump --format=custom --compress=9`, lưu vào thư mục `backups/` (đã chặn bởi `.gitignore`), kèm file `.sha256` kiểm toàn vẹn và tự xóa bản cũ hơn `14` ngày.

## 2. Kiểm chứng Khôi phục An toàn (`pg_restore --verify-only`)

Chế độ `--verify-only` tạo một DB tạm, khôi phục toàn bộ file `.dump` vào DB tạm đó, đếm số bảng `public`, rồi tự xóa DB tạm — **không ảnh hưởng dữ liệu đang chạy**:

```bash
# Linux / VPS (Docker)
DOCKER_PG_SERVICE=postgres ./scripts/backup/restore.sh --verify-only backups/lhu_mini_mart_YYYYMMDD_HHMMSS.dump

# Windows PowerShell
.\scripts\backup\restore.ps1 -DumpFile backups\lhu_mini_mart_YYYYMMDD_HHMMSS.dump -VerifyOnly
```

Để khôi phục đè trực tiếp vào DB chính khi có sự cố, dùng cờ `--confirm-overwrite` (Linux) hoặc `-ConfirmOverwrite` (Windows).

## 3. Đặt lịch Sao lưu Tự động (Cron trên VPS Linux)

```bash
# Mở crontab -e và thêm dòng sao lưu lúc 02:30 sáng mỗi ngày:
30 2 * * * cd /opt/lhu-mini-mart && DOCKER_PG_SERVICE=postgres ./scripts/backup/backup.sh >> /var/log/lhu-backup.log 2>&1
```

## 4. Rà soát Chống lộ Secret trước khi Push Git

```bash
python scripts/backup/audit_secrets.py
```
Kết quả `[OK]` xác nhận 0 file `.env`, 0 file `.dump`/`.sql`, và 0 API key/private key nào đang bị theo dõi trên Git.
