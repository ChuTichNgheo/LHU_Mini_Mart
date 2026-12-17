# Nhật ký Quyết định Kiến trúc (`docs/adr/`)

Thư mục này lưu **lý do đằng sau các quyết định lớn** của LHU Mini Mart (chọn công nghệ, mô hình thương mại, quy ước bảo mật, hoặc bỏ hẳn một hướng làm cũ). Mục đích: 1–3 năm sau, cả chủ sàn lẫn AI đều biết **vì sao** hệ thống được thiết kế như vậy để tránh vô tình đập bỏ thứ từng cân nhắc kỹ.

## Quy tắc viết ADR (Giữ ngắn ~25–40 dòng)

1. Đặt tên tăng dần: `0001-ten-quyet-dinh.md`, `0002-...`
2. **Chỉ tạo ADR cho quyết định có tác động lâu dài** (đổi cổng thanh toán, đổi kiến trúc lưu trữ, đổi luật hoa hồng/đối soát, thêm/bỏ một nền tảng lớn). Không viết ADR cho việc sửa nút hay đổi màu nhỏ.
3. Không sửa lịch sử quyết định cũ: nếu sau này đổi hướng, đánh dấu file cũ là `Superseded by 00XX` và tạo file mới.

## Mẫu chuẩn

```markdown
# ADR-00XX: <Tiêu đề ngắn>

- **Ngày:** YYYY-MM-DD
- **Trạng thái:** Accepted | Superseded by 00YY

## Bối cảnh
Vấn đề thực tế gặp phải là gì?

## Quyết định
Ta chốt làm theo phương án nào?

## Lý do
Vì sao chọn phương án này thay vì phương án khác?

## Hệ quả & Ràng buộc
Điểm được lợi, điểm cần chấp nhận và lưu ý cho người/AI sau này.
```

## Danh mục Quyết định

- [0001-core-architecture-2026.md](./0001-core-architecture-2026.md) — Kiến trúc Solo Founder Production 2026 (Monorepo 3 trải nghiệm, 3 nguồn hàng, VietQR/SSE, Media Adapter, Privacy-by-Design).
