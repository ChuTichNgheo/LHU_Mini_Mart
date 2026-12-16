import { fetchSitemapEntities, getSiteUrl } from "@/lib/seo-server";

export const revalidate = 300;

/**
 * Chuẩn GEO 2026 (/llms.txt): cung cấp ngữ cảnh cấu trúc sạch cho AI Search Engine
 * (ChatGPT Search, Perplexity, Gemini) trích dẫn chính xác về LHU Mini Mart.
 */
export async function GET() {
  const siteUrl = getSiteUrl();
  const { campuses, categories, products, vendors, posts } = await fetchSitemapEntities();

  const lines: string[] = [
    "# LHU Mini Mart — Sàn Thương mại Nội bộ Đại học Lạc Hồng (LHU)",
    "",
    "> Nền tảng đặt đồ ăn theo đợt 0% đội giá, kho bán lẻ tiện ích phòng thi và Góc Khởi nghiệp Sinh viên LHU phục vụ 9 cơ sở Đại học Lạc Hồng (Biên Hòa, Đồng Nai).",
    "",
    "## Thông tin Cốt lõi",
    "- **3 Nguồn hàng:** Quán đối tác quanh LHU (0% đội giá, 5% hoa hồng), Kho bán lẻ LHU (nước uống, snack, bút/giấy phòng thi), Shop Sinh viên LHU (handmade, đồ ăn nhà làm, tự giao sân trường 0đ hoặc gửi Trạm Ngăn A–F).",
    "- **Phí giao theo đợt:** Từ 3.000đ/đợt tại Trạm Ngăn A–F; 0đ ship với chế độ Tự giao sân trường (CAMPUS_MEETUP).",
    "- **Bảo mật (Luật 91/2025/QH15):** Mã nhận hàng 4 ký tự (VD: B482), tuyệt đối không in MSSV/họ tên đầy đủ/SĐT lên tem giấy.",
    "",
    "## 9 Cơ sở Đại học Lạc Hồng",
    ...campuses.map(
      (c) =>
        `- [Cơ sở ${c.short_code} — ${c.name}](${siteUrl}/co-so/${c.short_code.toLowerCase()}): ${c.status === "ACTIVE" ? "Đang phục vụ" : "Sắp mở trạm"}`
    ),
    "",
    "## Danh mục Sản phẩm",
    ...categories.map((cat) => `- [${cat.name}](${siteUrl}/danh-muc/${cat.slug})`),
    "",
    "## Quán Đối tác & Shop Sinh viên LHU",
    ...vendors.map((v) => `- [${v.name}](${siteUrl}/quan/${v.slug ?? v.id})`),
    "",
    "## Sản phẩm Nổi bật (Giá gốc VND)",
    ...products
      .slice(0, 20)
      .map(
        (p) =>
          `- [${p.name}](${siteUrl}/san-pham/${p.slug ?? p.id}) — ${p.base_price.toLocaleString("vi-VN")}đ`
      ),
    "",
    "## Cẩm nang & Chính sách",
    `- [Giới thiệu LHU Mini Mart](${siteUrl}/gioi-thieu)`,
    `- [Hướng dẫn mua hàng 4 chạm](${siteUrl}/huong-dan-mua-hang)`,
    `- [Chính sách giao hàng & Trạm A–F](${siteUrl}/chinh-sach-giao-hang)`,
    `- [Chính sách bảo mật Privacy-by-Design](${siteUrl}/chinh-sach-bao-mat)`,
    ...posts.slice(0, 10).map((post) => `- [${post.title}](${siteUrl}/blog/${post.slug})`),
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
