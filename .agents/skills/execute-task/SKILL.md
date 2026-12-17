---
name: execute-task
description: >-
  Thực thi trọn gói một tính năng hoặc thay đổi theo mô hình Vertical-Slice Full-Stack cho Solo Founder:
  lập kế hoạch kèm tự nhận biết hồ sơ cần lưu/sửa/xóa (Impact Check), code xuyên suốt Backend -> Shared Types -> Frontend,
  chạy test/build kiểm chứng, tự đồng bộ docs và kiểm tra sức khỏe môi trường AI bằng check-ai-env.mjs.
---

# Quy trình Thực thi Full-Stack Tự Đồng Bộ (`execute-task`)

## Nhịp 1 — Nạp Ngữ cảnh & Lập Kế hoạch (Kèm Impact Check)
1. Đọc [docs/CONTEXT.md](../../../docs/CONTEXT.md) để nắm trạng thái hiện tại.
2. Kích hoạt thêm **Skill miền tương ứng** (`domain-commerce-finance`, `domain-marketplace-ops`, `frontend-storefront-seo`, `backend-api-contracts`, `production-ops-deploy`) để mở đúng tài liệu và thư mục liên quan.
3. Trước khi viết code cho thay đổi có ý nghĩa, **bắt buộc** đối chiếu **Bảng Tác động** trong [AGENTS.md](../../../AGENTS.md) và ghi rõ mục **"Hồ sơ sẽ tự cập nhật / dọn dẹp"** ngay cuối kế hoạch (liệt kê file `docs/` cần sửa, mục cũ cần xóa, có cần tạo ADR trong `docs/adr/` không).

## Nhịp 2 — Thực thi Xuyên suốt Full-Stack
1. Sửa đồng bộ từ gốc đến ngọn (`services/api` + Alembic → `packages/shared-types` → `packages/api-client` → `apps/customer` / `apps/management`) để chạy thật end-to-end, không để placeholder nửa vời.
2. Giữ trọn các bất biến bảo mật, tài chính, Privacy-by-Design và không đưa ngôn ngữ đồ án lên giao diện khách.
3. Chạy đầy đủ kiểm chứng cho vùng đã chạm:
   - Backend: `ruff check` & `pytest` trong `services/api`
   - Packages / Frontend: `tsc --noEmit`, `vitest`, `next build` (`apps/customer`) / `vite build` (`apps/management`)

## Nhịp 3 — Tự Đồng bộ & Dọn dẹp Hồ sơ (Không được bỏ qua)
1. Thực hiện đúng danh sách cập nhật/xóa trong `docs/` đã xác định ở Nhịp 1 (ghi đè tại chỗ, xóa phần lỗi thời).
2. Chạy `node scripts/sync-context.mjs` và **ghi đè tại chỗ** mục `1. Trạng thái Hiện tại` & mục `4. 3 Thay đổi Gần nhất` trong `docs/CONTEXT.md` (giữ toàn file ≤ 150 dòng).
3. Cập nhật trạng thái trong `docs/TASKS.md` (nếu thuộc backlog hiện tại) và `docs/LICENSES.md` (nếu cài thêm thư viện ngoài mới).
4. Chạy `node scripts/check-ai-env.mjs` và đảm bảo **0 lỗi** trước khi báo hoàn tất cho chủ sàn.
