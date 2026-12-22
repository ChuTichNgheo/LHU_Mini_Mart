import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { JsonLd } from "@/components/json-ld";
import { InteractiveProductGrid } from "@/features/seo/interactive-product-grid";
import { buildBreadcrumbSchema } from "@/lib/json-ld";
import { fetchCategoryPageData, fetchSitemapEntities, getSiteUrl } from "@/lib/seo-server";

export const revalidate = 60;
export const dynamicParams = true;

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  const { categories } = await fetchSitemapEntities();
  return categories.map((cat) => ({ slug: cat.slug }));
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchCategoryPageData(slug);
  if (!data) {
    return {
      title: "Không tìm thấy danh mục",
      robots: { index: false, follow: false },
    };
  }

  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/danh-muc/${data.category.slug}`;
  const title = `${data.category.name} — Giá gốc giao 9 cơ sở LHU`;
  const description = `Đặt ${data.category.name.toLowerCase()} tại LHU Mini Mart: giá gốc tại quán 0% đội giá, nhận gọn tại Trạm Ngăn A–F Đại học Lạc Hồng.`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: canonicalUrl,
      title,
      description,
    },
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const data = await fetchCategoryPageData(slug);
  if (!data) notFound();

  const { category, allCategories, products } = data;
  const visual = resolveCategoryVisual(category.slug);
  const CategoryIcon = visual.icon;
  const siteUrl = getSiteUrl();

  const breadcrumbs = [
    { name: "Trang chủ", url: siteUrl },
    { name: category.name, url: `${siteUrl}/danh-muc/${category.slug}` },
  ];

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${category.name} — LHU Mini Mart`,
    url: `${siteUrl}/danh-muc/${category.slug}`,
    numberOfItems: products.length,
  };

  return (
    <div className="space-y-5">
      <JsonLd data={[collectionSchema, buildBreadcrumbSchema(breadcrumbs)]} />

      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
        <Link href="/" className="hover:text-[#0A4396]">
          Trang chủ
        </Link>
        <span>/</span>
        <span className="font-semibold text-[#111827]">{category.name}</span>
      </nav>

      <header className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-2">
          <span className="inline-flex rounded-full bg-[#EBF3FF] px-3 py-1 text-xs font-semibold text-[#0A4396]">
            {products.length} sản phẩm đang mở bán
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
            {visual.label}
          </h1>
          <p className="max-w-xl text-sm text-[#64748B]">
            {visual.sourceHint} — đặt trước giờ khóa đợt để nhận tại Trạm Ngăn A–F 9 cơ sở Đại học
            Lạc Hồng.
          </p>
        </div>
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#EBF3FF] text-[#0A4396]">
          <CategoryIcon className="h-8 w-8" strokeWidth={1.7} aria-hidden="true" />
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {allCategories.map((cat) => {
          const isCurrent = cat.slug === category.slug;
          return (
            <Link
              key={cat.id}
              href={`/danh-muc/${cat.slug}`}
              className={`inline-flex h-9 items-center rounded-full border px-4 text-xs font-semibold transition ${
                isCurrent
                  ? "border-[#0A4396] bg-[#0A4396] text-white"
                  : "border-[#E5E7EB] bg-white text-[#64748B] hover:border-[#0A4396] hover:text-[#0A4396]"
              }`}
            >
              {cat.name}
            </Link>
          );
        })}
      </div>

      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
        <InteractiveProductGrid products={products} categories={allCategories} />
      </div>
    </div>
  );
}
