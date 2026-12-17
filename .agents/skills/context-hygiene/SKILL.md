---
name: context-hygiene
description: >-
  Dọn dẹp tài liệu, xử lý thông tin bối cảnh thực tế mới (như phòng KTX, quy định cơ sở), ghi nhận quyết định kiến trúc (ADR),
  xóa nội dung lỗi thời và giữ docs/CONTEXT.md <= 150 dòng. Kích hoạt khi người dùng bổ sung bối cảnh mới, muốn dọn tài liệu,
  phát hiện doc lệch code, hoặc check-ai-env.mjs báo cảnh báo.
---

# Quy chuẩn Vệ sinh Ngữ cảnh & Bối cảnh Dài hạn (`context-hygiene`)

## 1. Bản đồ 8 Nguồn sự thật Duy nhất (Single Source of Truth)
- `docs/CONTEXT.md` — Trạng thái sống hiện tại (**≤ 150 dòng**, tối đa 3 thay đổi gần nhất).
- `docs/DOMAIN_CONTEXT.md` — Bối cảnh thực địa ĐH Lạc Hồng (9 cơ sở, KTX, khung giờ, mùa vụ, thói quen SV).
- `docs/business-rules.md` — Luật nghiệp vụ, giá, phí ship, hoa hồng, trạng thái, kiểm duyệt, Privacy.
- `docs/database-erd.md` — Schema PostgreSQL & quan hệ bảng đồng bộ với Alembic.
- `docs/architecture.md` & `docs/modules/README.md` — Kiến trúc tổng thể & ánh xạ module thực tế.
- `docs/ux-ui-spec.md` — Bản sắc thị giác & chuẩn UX/UI 3 vai trò.
- `docs/RUNBOOK.md` — Hướng dẫn `.env`, deploy, backup/restore & cứu hỏa live.
- `docs/adr/` — Nhật ký quyết định kiến trúc lớn (~25–40 dòng/file).

## 2. Xử lý khi Chủ sàn cung cấp Thông tin Bối cảnh Mới (VD: danh sách phòng KTX)
1. **Tách đôi ngay lập tức:**
   - **Quy tắc / ngữ cảnh thực địa** (VD: KTX có khu nào, giờ giới nghiêm, giao ở sảnh bảo vệ, quy ước định dạng mã phòng) → ghi vào `docs/DOMAIN_CONTEXT.md` (và `docs/business-rules.md` nếu đổi luật giao/ship).
   - **Danh sách dữ liệu lớn có cấu trúc** (VD: danh sách 200 số phòng KTX, thực đơn quán, giá bán) → **KHÔNG nhồi vào file `.md`**; đưa vào file dữ liệu cấu trúc (JSON/seed) trong `services/api/app/` và nạp vào bảng DB tương ứng (`pickup_locations`, `products`...), rồi chỉ ghi đường dẫn tham chiếu trong `docs/`.
2. Báo gọn cho chủ sàn biết phần nào đã lưu vào `docs/` và phần nào đã đưa vào dữ liệu/DB.

## 3. Quy tắc Chống Phình & Tự Dọn Dẹp
1. **Cấm tạo file rác:** Không tạo `SUMMARY*.md`, `NOTES*.md`, `PLAN_NEW.md`, `CHANGELOG_AI.md`, `*_OLD.md`.
2. **Xóa thẳng thay vì chắp vá:** Khi đổi kiến trúc hoặc bỏ tính năng, xóa hẳn mô tả cũ tại chỗ (Git đã lưu lịch sử).
3. **Khi nào tạo ADR (`docs/adr/00XX-*.md`):** Chỉ tạo khi ra quyết định có ảnh hưởng lâu dài (đổi cổng thanh toán, đổi lưu trữ, đổi mô hình doanh thu/kiến trúc). Dùng đúng mẫu trong `docs/adr/README.md`.

## 4. Kiểm chứng Sau khi Dọn
1. Chạy `node scripts/sync-context.mjs`.
2. Chạy `node scripts/check-ai-env.mjs` → sửa hết mọi lỗi lệch module, đường dẫn skill hỏng, quá 150 dòng hoặc file rác.
