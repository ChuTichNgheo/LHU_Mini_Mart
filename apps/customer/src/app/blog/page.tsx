import { BlogCategorySlugSchema, type BlogCategorySlug } from "@lhu-mini-mart/shared-types";
import type { Metadata } from "next";
import { BlogListView } from "@/features/blog/blog-list-view";
import { fetchBlogPostsSafe } from "@/features/blog/blog-server";

export const metadata: Metadata = {
  title: "Cẩm nang & Blog SEO Sinh viên LHU",
  description:
    "Khám phá quán ngon giá gốc quanh ĐH Lạc Hồng, mẹo chuẩn bị mùa thi, đồ ăn vặt và hướng dẫn đặt hàng LHU Mini Mart.",
};

interface BlogPageProps {
  searchParams: Promise<{ category?: string; q?: string }>;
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
