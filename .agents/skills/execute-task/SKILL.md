---
name: execute-task
description: >-
  Thực thi đúng 1 Task ID từ docs/TASKS.md theo cơ chế khóa phạm vi file (chống đụng code),
  kiểm thử độc lập và ghi đè tại chỗ cập nhật ngữ cảnh vào docs/CONTEXT.md sau khi xong.
  Kích hoạt khi người dùng yêu cầu làm một task cụ thể (VD: "làm task T02", "bắt đầu Phase 1").
---

# Quy trình Thực thi 1 Task Chống Đụng Code (`execute-task`)

## Bước 1 — Nạp Ngữ cảnh Tối giản (Không đọc tràn lan)
1. Đọc [docs/CONTEXT.md](../../../docs/CONTEXT.md) để nắm trạng thái hiện tại và hợp đồng đang khóa.
2. Đọc đúng dòng Task yêu cầu trong [docs/TASKS.md](../../../docs/TASKS.md): kiểm tra `Phụ thuộc` đã `DONE` chưa và ghi nhớ chính xác danh sách `Allowed Paths`.
3. Chỉ đọc thêm tài liệu module liên quan trực tiếp (trong `docs/architecture.md`, `docs/business-rules.md`, `docs/database-erd.md`) nếu Task đụng tới nghiệp vụ đó.

## Bước 2 — Thực thi Đúng Phạm vi File (`Allowed Paths`)
1. **Chỉ tạo/sửa/xóa file nằm trong `Allowed Paths`** của Task.
2. Nếu phát hiện cần đổi API contract hoặc kiểu dữ liệu dùng chung ngoài phạm vi (`packages/shared-types`, `packages/lhu-delivery-engine`): **dừng lại báo người dùng** để khóa contract trước, không sửa chéo ngầm làm vỡ module khác.
3. Viết code rõ ràng, tách hàm dễ hiểu để sinh viên giải thích được trong buổi vấn đáp và sửa nhanh được trong 10 phút.
4. Viết/chạy kiểm thử tương ứng (unit test / typecheck / build) theo đúng `DoD` của Task.

## Bước 3 — Đồng bộ Ngữ cảnh Ghi đè Tại chỗ (Bắt buộc trước khi báo xong)
1. Chạy `node scripts/sync-context.mjs` (nếu hook chưa tự chạy) để cập nhật khối `AUTO_SYNC` trong `docs/CONTEXT.md`.
2. **Ghi đè tại chỗ** (tuyệt đối không nối dài) mục `1. Trạng thái Hiện tại` và mục `4. Tối đa 3 Thay đổi Gần nhất` trong `docs/CONTEXT.md` (xóa dòng cũ nhất, giữ toàn bộ file $\le 150$ dòng).
3. Cập nhật trạng thái Task từ `TODO`/`IN_PROGRESS` sang `DONE` trong `docs/TASKS.md`.
4. Nếu cài thêm thư viện mã nguồn mở mới → bổ sung 1 dòng vào `docs/LICENSES.md`.
5. Nếu có lỗi/thiếu sót từ AI đã phát hiện và sửa → ghi nhận 1 dòng ngắn vào `docs/ai-log.md` (phục vụ Tiêu chí 10).
