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

      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-semibold text-[#52607A]">
        <Link href="/" className="hover:text-[#16213E]">
          Trang chủ
        </Link>
        <span>/</span>
        <span className="text-[#16213E]">{category.name}</span>
      </nav>

      {/* Header ngành hàng kèm ảnh 3D Clay */}
      <header className="clay-surface flex flex-col items-start justify-between gap-4 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-2">
          <span className="font-mono-code inline-flex rounded-md border border-[#D8E2EE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#52607A]">
            [{visual.monoCode}] · {products.length} SẢN PHẨM
          </span>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#16213E] sm:text-3xl">
            {visual.label}
          </h1>
          <p className="max-w-xl text-sm text-[#52607A]">
            {visual.sourceHint} — đặt trước giờ khóa đợt để nhận tại Trạm Ngăn A–F 9 cơ sở Đại học
            Lạc Hồng.
          </p>
        </div>
        <img
          src={visual.clayImage}
          alt={visual.label}
          className="h-28 w-28 shrink-0 rounded-2xl object-contain sm:h-32 sm:w-32"
        />
      </header>

      {/* Chuyển nhanh các danh mục khác */}
      <div className="flex flex-wrap gap-2">
        {allCategories.map((cat) => {
          const isCurrent = cat.slug === category.slug;
          return (
            <Link
              key={cat.id}
              href={`/danh-muc/${cat.slug}`}
              className={`inline-flex h-9 items-center rounded-full border px-4 text-xs font-bold transition ${
                isCurrent
                  ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5]"
                  : "border-[#D8E2EE] bg-[#FAF9F5] text-[#52607A] hover:border-[#16213E] hover:text-[#16213E]"
              }`}
            >
              {cat.name}
            </Link>
          );
        })}
      </div>

      <InteractiveProductGrid products={products} categories={allCategories} />
    </div>
  );
}
