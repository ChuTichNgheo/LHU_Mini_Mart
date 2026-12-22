import type {
  BlogPostDetail,
  Campus,
  ProductDetail,
  ProductReviewSummary,
  Vendor,
} from "@lhu-mini-mart/shared-types";

export interface BreadcrumbItem {
  name: string;
  url: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export function buildOrganizationSchema(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "LHU Mini Mart",
    url: siteUrl,
    logo: {
      "@type": "ImageObject",
      url: `${siteUrl}/icon-512.png`,
      width: 512,
      height: 512,
    },
    image: `${siteUrl}/icon-512.png`,
    description:
      "Sàn thương mại điện tử đa ngành nội bộ Đại học Lạc Hồng (LHU): cơm quán đối tác 0% đội giá, kho bán lẻ tiện ích và Góc Khởi nghiệp Sinh viên LHU.",
    address: {
      "@type": "PostalAddress",
      streetAddress: "Số 10 Huỳnh Văn Nghệ, Phường Bửu Long",
      addressLocality: "Biên Hòa",
      addressRegion: "Đồng Nai",
      addressCountry: "VN",
    },
  };
}

export function buildWebSiteSchema(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "LHU Mini Mart",
    alternateName: ["LHU Mini Mart — ĐH Lạc Hồng", "Siêu thị Sinh viên LHU"],
    url: siteUrl,
    inLanguage: "vi-VN",
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildProductSchema(
  siteUrl: string,
  detail: ProductDetail,
  reviewSummary?: ProductReviewSummary
) {
  const { product, vendor } = detail;
  const slug = product.slug ?? product.id;
  const productUrl = `${siteUrl}/san-pham/${slug}`;
  const ratingValue = reviewSummary?.rating_avg ?? product.rating_avg ?? 4.9;
  const reviewCount = reviewSummary?.review_count ?? product.review_count ?? 0;

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description:
      product.seo_description ??
      product.description ??
      `${product.name} giao tận 9 cơ sở Đại học Lạc Hồng với giá gốc tại quán.`,
    sku: product.sku ?? product.id,
    image: product.image_url
      ? [product.image_url, ...(product.gallery_urls ?? [])]
      : [`${siteUrl}/san-pham/${slug}/opengraph-image`],
    brand: {
      "@type": "Brand",
      name: vendor.name,
    },
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "VND",
      price: product.base_price,
      availability: product.is_active
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      seller: {
        "@type": "Organization",
        name: vendor.name,
      },
    },
  };

  if (reviewCount > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(ratingValue.toFixed(1)),
      reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  if (reviewSummary && reviewSummary.reviews.length > 0) {
    schema.review = reviewSummary.reviews.slice(0, 5).map((rev) => ({
      "@type": "Review",
      author: {
        "@type": "Person",
        name: rev.author_display_name,
      },
      datePublished: rev.created_at,
      reviewBody: rev.comment ?? "Sản phẩm đúng mô tả, giao đúng giờ tại trạm LHU.",
      reviewRating: {
        "@type": "Rating",
        ratingValue: rev.rating,
        bestRating: 5,
        worstRating: 1,
      },
    }));
  }

  return schema;
}

export function buildLocalBusinessSchema(
  siteUrl: string,
  params: { vendor?: Vendor; campus?: Campus }
) {
  if (params.vendor) {
    const v = params.vendor;
    const slug = v.slug ?? v.id;
    return {
      "@context": "https://schema.org",
      "@type": v.vendor_type === "PARTNER" ? "FoodEstablishment" : "Store",
      name: v.name,
      url: `${siteUrl}/quan/${slug}`,
      description:
        v.story ??
        `${v.name} — Đối tác phục vụ sinh viên Đại học Lạc Hồng qua LHU Mini Mart.`,
      priceRange: "6.000đ - 45.000đ",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Biên Hòa",
        addressRegion: "Đồng Nai",
        addressCountry: "VN",
      },
    };
  }

  const c = params.campus;
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: c ? `Trạm LHU Mini Mart — Cơ sở ${c.short_code}` : "LHU Mini Mart",
    url: c ? `${siteUrl}/co-so/${c.short_code.toLowerCase()}` : siteUrl,
    description: c
      ? `Điểm giao nhận theo đợt Ngăn A–F tại ${c.name}, Đại học Lạc Hồng Biên Hòa.`
      : "Điểm giao nhận LHU Mini Mart tại Đại học Lạc Hồng.",
    priceRange: "6.000đ - 45.000đ",
    address: {
      "@type": "PostalAddress",
      streetAddress: c?.name ?? "Đại học Lạc Hồng, Bửu Long",
      addressLocality: "Biên Hòa",
      addressRegion: "Đồng Nai",
      addressCountry: "VN",
    },
  };
}

export function buildFaqSchema(faqs: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

function normalizeAssetUrl(rawUrl: string | null | undefined, siteUrl: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) return `${siteUrl}${trimmed}`;
  try {
    const parsed = new URL(trimmed);
    const canonical = new URL(siteUrl);
    const stripWww = (host: string) => host.replace(/^www\./i, "").toLowerCase();
    if (stripWww(parsed.hostname) === stripWww(canonical.hostname)) {
      return `${canonical.origin}${parsed.pathname}${parsed.search}`;
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

export function buildArticleSchema(siteUrl: string, post: BlogPostDetail) {
  const articleUrl = `${siteUrl}/blog/${post.slug}`;
  const normalizedImage = normalizeAssetUrl(post.cover_image_url, siteUrl);
  const publishedIso = post.published_at ?? new Date().toISOString();
  const modifiedIso = post.updated_at ?? publishedIso;

  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.meta_description || post.excerpt,
    inLanguage: "vi-VN",
    url: articleUrl,
    image: [normalizedImage ?? `${siteUrl}/opengraph-image`],
    datePublished: publishedIso,
    dateModified: modifiedIso,
    keywords: post.tags.join(", "),
    author: {
      "@type": "Organization",
      name: "Ban Biên tập LHU Mini Mart",
      url: siteUrl,
    },
    publisher: {
      "@type": "Organization",
      name: "LHU Mini Mart",
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/icon-512.png`,
        width: 512,
        height: 512,
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": articleUrl,
    },
  };
}
