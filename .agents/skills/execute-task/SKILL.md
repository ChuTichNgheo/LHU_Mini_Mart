---
name: execute-task
description: >-
  Thực thi một Milestone / Wave tính năng theo hướng Vertical-Slice Full-Stack cho mô hình Solo Founder:
  thiết kế sạch, code xuyên suốt Backend -> Shared Types -> Frontend, kiểm thử độc lập và ghi đè tại chỗ
  docs/CONTEXT.md sau khi xong.
---

# Quy trình Thực thi Milestone Full-Stack (`execute-task`)

## Bước 1 — Nạp Ngữ cảnh Gọn
1. Đọc [docs/CONTEXT.md](../../../docs/CONTEXT.md) để nắm trạng thái hệ thống và kiến trúc hiện tại.
2. Chỉ đọc thêm file code hoặc tài liệu liên quan trực tiếp đến tính năng sắp làm.

## Bước 2 — Thực thi Xuyên suốt Full-Stack (High-Agency)
1. **Không bị khóa phạm vi file:** Chủ động sửa đồng bộ mọi lớp liên quan (`services/api` + Alembic migration → `packages/shared-types` → `packages/api-client` → `apps/customer` / `apps/management`) để tính năng chạy thật từ đầu đến cuối, không để mock/placeholder nửa vời.
2. **Tiêu chuẩn 2026:** Giao diện có chiều sâu, micro-interactions mượt, SEO/GEO chuẩn thực chiến, không lộ ngôn ngữ đồ án; Backend chuẩn bảo mật, idempotent, tối ưu truy vấn.
3. **Kiểm chứng thật:** Chạy đầy đủ test & build tương ứng (`pytest`, `ruff`, `vitest`, `tsc --noEmit`, `next build` / `vite build`) trước khi báo hoàn tất.

## Bước 3 — Đồng bộ Ngữ cảnh Ghi đè Tại chỗ
1. Chạy `node scripts/sync-context.mjs` (nếu hook chưa tự chạy) để cập nhật bảng `AUTO_SYNC` trong `docs/CONTEXT.md`.
2. **Ghi đè tại chỗ** mục `1. Trạng thái Hiện tại` và mục `4. 3 Thay đổi Gần nhất` trong `docs/CONTEXT.md` (giữ toàn bộ file ≤ 150 dòng).
3. Nếu cài thêm thư viện mã nguồn mở mới → cập nhật gọn 1 dòng vào `docs/LICENSES.md` nếu cần theo dõi giấy phép.
