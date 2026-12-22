import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo-server";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/san-pham/",
          "/danh-muc/",
          "/quan/",
          "/co-so/",
          "/blog",
          "/blog/",
          "/gioi-thieu",
          "/huong-dan-mua-hang",
          "/chinh-sach-giao-hang",
          "/chinh-sach-bao-mat",
          "/lien-he",
          "/contact",
          "/llms.txt",
        ],
        disallow: ["/checkout", "/orders", "/auth", "/api/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
