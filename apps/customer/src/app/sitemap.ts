import type { MetadataRoute } from "next";
import { fetchSitemapEntities, getSiteUrl } from "@/lib/seo-server";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();
  const { campuses, categories, products, vendors, posts } = await fetchSitemapEntities();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: "hourly", priority: 1.0 },
    { url: `${siteUrl}/blog`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/ban-hang`, lastModified: now, changeFrequency: "weekly", priority: 0.75 },
    { url: `${siteUrl}/gioi-thieu`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    {
      url: `${siteUrl}/huong-dan-mua-hang`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/chinh-sach-giao-hang`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/chinh-sach-bao-mat`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    { url: `${siteUrl}/lien-he`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
  ];

  const campusRoutes: MetadataRoute.Sitemap = campuses.map((c) => ({
    url: `${siteUrl}/co-so/${c.short_code.toLowerCase()}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.85,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: `${siteUrl}/danh-muc/${cat.slug}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.85,
  }));

  const vendorRoutes: MetadataRoute.Sitemap = vendors.map((v) => ({
    url: `${siteUrl}/quan/${v.slug ?? v.id}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  const productRoutes: MetadataRoute.Sitemap = products.map((p) => ({
    url: `${siteUrl}/san-pham/${p.slug ?? p.id}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.9,
  }));

  const blogRoutes: MetadataRoute.Sitemap = posts.map((post) => ({
    url: `${siteUrl}/blog/${post.slug}`,
    lastModified: post.published_at ? new Date(post.published_at) : now,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [
    ...staticRoutes,
    ...campusRoutes,
    ...categoryRoutes,
    ...vendorRoutes,
    ...productRoutes,
    ...blogRoutes,
  ];
}
