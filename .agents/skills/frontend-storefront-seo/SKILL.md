---
name: frontend-storefront-seo
description: >-
  Bản đồ điều hướng cho giao diện Khách hàng (apps/customer): Design System Royal Blue Minimalist (#0A4396),
  Feature Flags mềm, SSR/ISR SEO & GEO, Blog Shoppable, JSON-LD, PWA và tối ưu Core Web Vitals. Kích hoạt khi
  chỉnh sửa trang bán hàng, component UI khách hàng, tìm kiếm, blog, metadata SEO hoặc tốc độ tải trang.
---

# Miền Storefront Khách hàng & SEO/GEO (`frontend-storefront-seo`)

## 1. Mở đọc ngay khi đụng miền này (Reading Map)
- **Tài liệu bắt buộc:** `docs/ux-ui-spec.md` (mục 1, 2, 4), `docs/DOMAIN_CONTEXT.md`.
- **Thiết kế, Feature Flags & Component lõi:** `apps/customer/src/components/category-tokens.ts`, `apps/customer/src/components/app-shell.tsx`, `apps/customer/src/features/config/feature-flags-context.tsx`, `apps/customer/src/app/globals.css`.
- **SEO / GEO & SSR:** `apps/customer/src/lib/seo-server.ts`, `apps/customer/src/lib/json-ld.ts`, `apps/customer/src/components/json-ld.tsx`, `apps/customer/src/app/sitemap.ts`, `apps/customer/src/app/robots.ts`, `apps/customer/src/app/llms.txt/`.
- **Các tuyến & feature chính:** `apps/customer/src/app/`, `apps/customer/src/features/products/`, `apps/customer/src/features/config/`, `apps/customer/src/features/blog/`, `apps/customer/src/features/seo/`, `apps/customer/src/features/contact/`, `apps/customer/src/features/ai-assistant/`.

## 2. Chuẩn Giao diện & Thương mại Thật (Cấm phá)
1. **Bản sắc thị giác cố định (Royal Blue Minimalist):** Primary `#0A4396` (hover `#08357A`) · Soft `#EBF3FF` · Canvas `#FFFFFF`/`#F5F7FA` · Viền `#E5E7EB`/`#E2E8F0` · Chữ `#111827`/`#64748B` · Nút thêm nhanh `+` `#FFD600` · Duy nhất font `Be Vietnam Pro` (`tabular-nums`) · Icon nét mảnh `lucide-react` 1 màu (không dùng Warm Cream, không dùng 3D Clay, không dùng linh vật SVG).
2. **Bố cục chuẩn đặt món nhanh & Feature Flags:** Cột danh mục dọc bên trái + lưới sản phẩm 2 cột (mobile) / 4 cột (desktop) với thẻ tối giản (ảnh vuông `1:1` bo `12px`, không badge đè ảnh), dải đợt giao `#EBF3FF` 1 dòng, Bottom Nav 4 tab trên mobile; luôn tôn trọng `useFeatureFlags()` để ẩn các luồng khóa mềm (`STUDENT_SHOP`, `AI`, `BLOG`, `EXPRESS`, `REVIEWS`, `PROMOTIONS`).
3. **Cấm tuyệt đối ngôn ngữ đồ án:** Không bao giờ hiển thị `Plugin A`, `Plugin C`, `MVP`, `SANDBOX`, `Thanh toán thử`, `Tiêu chí` trên UI khách hàng.
4. **Hiệu năng & SEO:** Không kéo thư viện nặng của Admin (`maplibre-gl`, `recharts`) sang `apps/customer`; giữ Core Web Vitals xanh (`LCP < 2.5s`, `INP < 200ms`, `CLS < 0.1`); đảm bảo JSON-LD và On-Demand Revalidate không bị gãy khi đổi route.

## 3. Đồng bộ & Kiểm chứng
- Nếu đổi token màu, font, layout chuẩn → cập nhật `docs/ux-ui-spec.md`.
- Chạy `tsc --noEmit`, `vitest` và `next build` trong `apps/customer`.
