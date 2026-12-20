import { BlogCategorySlugSchema, type BlogCategorySlug } from "@lhu-mini-mart/shared-types";
import type { Metadata } from "next";
import { BlogListView } from "@/features/blog/blog-list-view";
import { fetchBlogPostsSafe } from "@/features/blog/blog-server";
import { getSiteUrl } from "@/lib/seo-server";

interface BlogPageProps {
  searchParams: Promise<{ category?: string; q?: string }>;
}

export async function generateMetadata({ searchParams }: BlogPageProps): Promise<Metadata> {
  const params = await searchParams;
  const siteUrl = getSiteUrl();
  const hasSearchQuery = Boolean(params.q?.trim());

  return {
    title: "Cẩm nang & Blog SEO Sinh viên LHU",
    description:
      "Khám phá quán ngon giá gốc quanh ĐH Lạc Hồng, mẹo chuẩn bị mùa thi, đồ ăn vặt và hướng dẫn đặt hàng LHU Mini Mart.",
    alternates: {
      canonical: `${siteUrl}/blog`,
    },
    robots: hasSearchQuery
      ? { index: false, follow: true }
      : { index: true, follow: true },
    openGraph: {
      type: "website",
      url: `${siteUrl}/blog`,
      title: "Cẩm nang & Blog SEO Sinh viên LHU | LHU Mini Mart",
      description:
        "Khám phá quán ngon giá gốc quanh ĐH Lạc Hồng, mẹo chuẩn bị mùa thi, đồ ăn vặt và hướng dẫn đặt hàng LHU Mini Mart.",
    },
  };
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  const params = await searchParams;
  const parsedCategory = BlogCategorySlugSchema.safeParse(params.category);
  const activeCategory: BlogCategorySlug | undefined = parsedCategory.success
    ? parsedCategory.data
    : undefined;
  const query = params.q?.trim() || undefined;

  const { posts, offline } = await fetchBlogPostsSafe({
    category_slug: activeCategory,
    q: query,
  });

  return (
    <BlogListView
      posts={posts}
      activeCategory={activeCategory}
      query={query}
      offline={offline}
    />
  );
}
