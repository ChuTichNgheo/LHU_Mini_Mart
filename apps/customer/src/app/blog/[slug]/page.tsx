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
  fetchSitemapEntities,
  getSiteUrl,
  normalizeSiteAssetUrl,
} from "@/lib/seo-server";

export const revalidate = 60;
export const dynamicParams = true;

interface BlogDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  const { posts } = await fetchSitemapEntities();
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: BlogDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await fetchBlogDetailWithFallback(slug);
  if (!post) {
    return {
      title: "Không tìm thấy bài viết",
      robots: { index: false, follow: false },
    };
  }
  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/blog/${post.slug}`;
  const coverImage =
    normalizeSiteAssetUrl(post.cover_image_url, siteUrl) ?? `${siteUrl}/opengraph-image`;
  const seoTitle = post.meta_title || post.title;
  const seoDescription = post.meta_description || post.excerpt;

  return {
    title: seoTitle,
    description: seoDescription,
    keywords: post.tags,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      type: "article",
      locale: "vi_VN",
      url: canonicalUrl,
      siteName: "LHU Mini Mart",
      title: seoTitle,
      description: seoDescription,
      publishedTime: post.published_at ?? undefined,
      modifiedTime: post.updated_at ?? post.published_at ?? undefined,
      tags: post.tags,
      images: [
        {
          url: coverImage,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seoTitle,
      description: seoDescription,
      images: [coverImage],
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
      <BlogDetailView
        post={post}
        productsBySlug={productsBySlug}
        faqs={faqs}
        coverImageUrl={normalizeSiteAssetUrl(post.cover_image_url, siteUrl)}
      />
    </>
  );
}
