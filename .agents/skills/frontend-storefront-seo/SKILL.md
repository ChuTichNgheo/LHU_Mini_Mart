---
name: frontend-storefront-seo
description: >-
  Bản đồ điều hướng cho giao diện Khách hàng (apps/customer): Design System Cool Blueprint x Warm Cream x 3D Clay,
  SSR/ISR SEO & GEO, Blog Shoppable, JSON-LD, PWA và tối ưu Core Web Vitals. Kích hoạt khi chỉnh sửa trang bán hàng,
  component UI khách hàng, tìm kiếm, blog, metadata SEO hoặc tốc độ tải trang.
---

# Miền Storefront Khách hàng & SEO/GEO (`frontend-storefront-seo`)

## 1. Mở đọc ngay khi đụng miền này (Reading Map)
- **Tài liệu bắt buộc:** `docs/ux-ui-spec.md` (mục 1, 2, 5), `docs/DOMAIN_CONTEXT.md`.
- **Thiết kế & Component lõi:** `apps/customer/src/components/category-tokens.ts`, `apps/customer/src/components/app-shell.tsx`, `apps/customer/src/components/lhu-mascot.tsx`, `apps/customer/src/app/globals.css`.
- **SEO / GEO & SSR:** `apps/customer/src/lib/seo-server.ts`, `apps/customer/src/lib/json-ld.ts`, `apps/customer/src/components/json-ld.tsx`, `apps/customer/src/app/sitemap.ts`, `apps/customer/src/app/robots.ts`, `apps/customer/src/app/llms.txt/`.
- **Các tuyến & feature chính:** `apps/customer/src/app/`, `apps/customer/src/features/products/`, `apps/customer/src/features/blog/`, `apps/customer/src/features/seo/`, `apps/customer/src/features/contact/`, `apps/customer/src/features/ai-assistant/`.

## 2. Chuẩn Giao diện & Thương mại Thật (Cấm phá)
1. **Bản sắc thị giác cố định:** Nền Xanh Băng `#EDF3FA` · Thẻ Kem Trắng `#FAF9F5` · Chữ Deep Navy `#16213E` · Nhấn Terracotta `#D85A2A` & 4 màu ngành hàng + 4 ảnh 3D Clay (`/images/clay/*.jpg`) + Phosphor Icons Duotone/Fill + 3 font (`Plus Jakarta Sans`, `Be Vietnam Pro`, `JetBrains Mono`).
2. **Above-the-Fold & Không trùng điều khiển:** Không đặt khối tối nặng đè đầu trang; hàng sản phẩm đầu tiên phải lộ sớm trên cả Mobile & Desktop; chỉ giữ 1 thanh Search (`⌘K`) + 1 nút `Hỏi AI` tích hợp.
3. **Cấm tuyệt đối ngôn ngữ đồ án:** Không bao giờ hiển thị `Plugin A`, `Plugin C`, `MVP`, `SANDBOX`, `Thanh toán thử`, `Tiêu chí` trên UI khách hàng.
4. **Hiệu năng & SEO:** Không kéo thư viện nặng của Admin (`maplibre-gl`, `recharts`) sang `apps/customer`; giữ Core Web Vitals xanh (`LCP < 2.5s`, `INP < 200ms`, `CLS < 0.1`); đảm bảo JSON-LD và On-Demand Revalidate không bị gãy khi đổi route.

## 3. Đồng bộ & Kiểm chứng
- Nếu đổi token màu, font, layout chuẩn → cập nhật `docs/ux-ui-spec.md`.
- Chạy `tsc --noEmit`, `vitest` và `next build` trong `apps/customer`.
