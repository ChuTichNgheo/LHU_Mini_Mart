import type { Product } from "@lhu-mini-mart/shared-types";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { BlogDetailView } from "@/features/blog/blog-detail-view";
import {
  buildArticleSchema,
  buildBreadcrumbSchema,
  buildFaqSchema,
  type FaqItem,
} from "@/lib/json-ld";
import {
  fetchAllProductsForLookup,
  fetchBlogDetailWithFallback,
  getSiteUrl,
} from "@/lib/seo-server";

export const revalidate = 60;

interface BlogDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: BlogDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await fetchBlogDetailWithFallback(slug);
  if (!post) {
    return { title: "Không tìm thấy bài viết" };
  }
  return {
    title: post.meta_title || post.title,
    description: post.meta_description || post.excerpt,
    openGraph: {
      type: "article",
      title: post.meta_title || post.title,
      description: post.meta_description || post.excerpt,
      images: post.cover_image_url ? [{ url: post.cover_image_url }] : undefined,
    },
  };
}

export default async function BlogDetailPage({ params }: BlogDetailPageProps) {
  const { slug } = await params;
  const [post, allProducts] = await Promise.all([
    fetchBlogDetailWithFallback(slug),
    fetchAllProductsForLookup(),
  ]);
  if (!post) {
    notFound();
  }

  const productsBySlug: Record<string, Product> = {};
  for (const p of allProducts) {
    if (p.slug) productsBySlug[p.slug] = p;
  }

  const siteUrl = getSiteUrl();
  const faqs: FaqItem[] = [
    {
      question: "Đặt món trực tiếp từ bài viết Cẩm nang LHU có giữ giá gốc không?",
      answer:
        "Có. Mọi nút Thêm ngay trong bài viết đều kết nối trực tiếp giỏ hàng LHU Mini Mart với đúng giá gốc tại quán (0% đội giá).",
    },
    {
      question: "Nhận hàng ở cơ sở nào của Đại học Lạc Hồng?",
      answer:
        "Bạn có thể chọn bất kỳ cơ sở nào đang mở trong 9 cơ sở LHU (1–6, D, K, T) và nhận tại Trạm Ngăn A–F bằng mã 4 ký tự bảo mật.",
    },
  ];

  const breadcrumbs = [
    { name: "Trang chủ", url: siteUrl },
    { name: "Cẩm nang LHU", url: `${siteUrl}/blog` },
    { name: post.title, url: `${siteUrl}/blog/${post.slug}` },
  ];

  return (
    <>
      <JsonLd
        data={[
          buildArticleSchema(siteUrl, post),
          buildFaqSchema(faqs),
          buildBreadcrumbSchema(breadcrumbs),
        ]}
      />
      <BlogDetailView post={post} productsBySlug={productsBySlug} faqs={faqs} />
    </>
  );
}
