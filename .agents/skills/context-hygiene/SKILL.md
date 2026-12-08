---
name: context-hygiene
description: >-
  Dọn dẹp và giữ file ngữ cảnh ngắn gọn bằng cơ chế ghi đè tại chỗ, tránh sinh thêm nhiều file tóm tắt rác.
  Kích hoạt khi người dùng muốn dọn tài liệu, đồng bộ lại ngữ cảnh sau khi thêm/sửa/xóa code, hoặc khi docs/CONTEXT.md vượt quá 150 dòng.
---

# Quy tắc Vệ sinh Ngữ cảnh (Anti-Bloat Policy)

1. **Một nguồn sự thật duy nhất (Single Source of Truth):**
   - Trạng thái sống: `docs/CONTEXT.md` (giới hạn **≤ 150 dòng**).
   - Kế hoạch tổng: `docs/MASTER_PLAN.md`.
   - Danh sách task & khóa phạm vi file: `docs/TASKS.md`.
   - Luật nghiệp vụ: `docs/business-rules.md`.
   - Tiêu chí chấm điểm: `docs/tieu-chi-cham-diem.md`.
2. **Cấm tạo file rác/trùng lặp:** Không tạo các file kiểu `SUMMARY.md`, `NOTES_v2.md`, `PLAN_NEW.md`, `CHANGELOG_AI.md`. Mọi cập nhật đều **ghi đè trực tiếp** vào đúng file chủ quản tương ứng.
3. **Thay thế thay vì chắp vá:** Khi thay đổi kiến trúc hoặc bỏ một tính năng, xóa hẳn phần mô tả lỗi thời thay vì ghi thêm ghi chú "cũ/mới" dài dòng.
4. **Cửa sổ trượt 3 dòng:** Mục `Thay đổi gần nhất` trong `docs/CONTEXT.md` luôn chỉ giữ tối đa **3 mục mới nhất**; lịch sử chi tiết do Git lưu.
5. **Đồng bộ tự động:** Chạy `node scripts/sync-context.mjs` để tự động cập nhật bảng số file & cấu trúc thực tế trong khối `<!-- AUTO_SYNC:START --> ... <!-- AUTO_SYNC:END -->`.
