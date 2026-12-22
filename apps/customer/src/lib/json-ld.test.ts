import { describe, expect, it } from "vitest";
import {
  FALLBACK_BLOG_DETAILS,
  FALLBACK_CAMPUSES,
  FALLBACK_CATEGORIES,
  FALLBACK_PRODUCTS,
  FALLBACK_VENDORS,
} from "@/features/products/fallback-catalog-data";
import {
  buildArticleSchema,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildLocalBusinessSchema,
  buildProductSchema,
} from "./json-ld";

describe("JSON-LD Schema builders", () => {
  const siteUrl = "https://lhumart.vn";

  it("builds Product schema with VND Offer and AggregateRating", () => {
    const product = FALLBACK_PRODUCTS[0];
    const vendor = FALLBACK_VENDORS[0];
    const schema = buildProductSchema(
      siteUrl,
      {
        product,
        category: FALLBACK_CATEGORIES[0],
        vendor: {
          id: vendor.id,
          slug: vendor.slug ?? null,
          name: vendor.name,
          short_name: vendor.short_name,
          vendor_type: vendor.vendor_type,
          vendor_status: vendor.vendor_status,
        },
        related_products: [],
      },
      {
        product_id: product.id,
        rating_avg: 4.9,
        review_count: 142,
        breakdown: { "5": 130, "4": 12 },
        reviews: [],
      }
    );

    expect(schema["@type"]).toBe("Product");
    expect((schema.offers as { priceCurrency: string }).priceCurrency).toBe("VND");
    expect((schema.aggregateRating as { reviewCount: number }).reviewCount).toBe(142);
  });

  it("builds Breadcrumb, LocalBusiness and FAQ schemas cleanly", () => {
    const bc = buildBreadcrumbSchema([
      { name: "Trang chủ", url: siteUrl },
      { name: "Đồ ăn", url: `${siteUrl}/danh-muc/food` },
    ]);
    expect(bc.itemListElement).toHaveLength(2);
    expect(bc.itemListElement[1].position).toBe(2);

    const campusSchema = buildLocalBusinessSchema(siteUrl, { campus: FALLBACK_CAMPUSES[0] });
    expect(campusSchema["@type"]).toBe("LocalBusiness");
    expect(campusSchema.url).toContain("/co-so/3");

    const faq = buildFaqSchema([{ question: "Phí ship?", answer: "Từ 3.000đ mỗi đợt." }]);
    expect(faq["@type"]).toBe("FAQPage");
    expect(faq.mainEntity).toHaveLength(1);
  });

  it("normalizes www cover image URLs and emits WebPage mainEntityOfPage in Article schema", () => {
    const post = {
      ...FALLBACK_BLOG_DETAILS[0],
      cover_image_url: "https://www.lhumart.vn/uploads/com-tam-lhu.webp",
    };
    const article = buildArticleSchema(siteUrl, post);
    expect(article["@type"]).toBe("Article");
    expect(article.image).toEqual(["https://lhumart.vn/uploads/com-tam-lhu.webp"]);
    expect(article.inLanguage).toBe("vi-VN");
    expect(article.mainEntityOfPage).toEqual({
      "@type": "WebPage",
      "@id": `${siteUrl}/blog/${post.slug}`,
    });
  });
});
