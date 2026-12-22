import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { JsonLd } from "@/components/json-ld";
import { StudentShopFlagGate } from "@/features/blog/blog-flag-gate";
import { formatVnd } from "@/features/cart/cart-logic";
import { SafeProductImage } from "@/features/products/product-image";
import { resolvePrimaryProductImage } from "@/features/products/product-image-utils";
import { InteractiveProductGrid } from "@/features/seo/interactive-product-grid";
import { ProductDetailPurchase } from "@/features/seo/product-detail-purchase";
import {
  ProductRatingPill,
  ProductReviewsSection,
} from "@/features/seo/product-reviews-section";
import { buildBreadcrumbSchema, buildProductSchema } from "@/lib/json-ld";
import { fetchProductDetailBySlug, fetchSitemapEntities, getSiteUrl } from "@/lib/seo-server";

export const revalidate = 60;
export const dynamicParams = true;

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  const { products } = await fetchSitemapEntities();
  return products.map((p) => ({ slug: p.slug ?? p.id }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchProductDetailBySlug(slug);
  if (!data) {
    return {
      title: "Không tìm thấy sản phẩm",
      robots: { index: false, follow: false },
    };
  }

  const { product, vendor } = data.detail;
  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/san-pham/${product.slug ?? product.id}`;
  const title = product.seo_title || `${product.name} — ${formatVnd(product.base_price)}`;
  const description =
    product.seo_description ||
    `${product.name} từ ${vendor.name} chỉ ${formatVnd(product.base_price)} (0% đội giá). Giao theo đợt tại 9 cơ sở Đại học Lạc Hồng.`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "website",
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const data = await fetchProductDetailBySlug(slug);
  if (!data) notFound();

  const { detail, reviews } = data;
  const { product, category, vendor, related_products } = detail;
  const visual = resolveCategoryVisual(category.slug);
  const primaryImage = resolvePrimaryProductImage(product);
  const siteUrl = getSiteUrl();
  const isPartnerFood = product.source_type === "PARTNER_FOOD";
  const isStudentShop = vendor.vendor_type === "STUDENT_SHOP";

  const breadcrumbs = [
    { name: "Trang chủ", url: siteUrl },
    { name: category.name, url: `${siteUrl}/danh-muc/${category.slug}` },
    { name: product.name, url: `${siteUrl}/san-pham/${product.slug ?? product.id}` },
  ];

  return (
    <StudentShopFlagGate isStudentShop={isStudentShop}>
      <div className="space-y-6">
        <JsonLd
          data={[
            buildProductSchema(siteUrl, detail, reviews),
            buildBreadcrumbSchema(breadcrumbs),
          ]}
        />

        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#64748B]"
        >
          <Link href="/" className="hover:text-[#0A4396]">
            Trang chủ
          </Link>
          <span>/</span>
          <Link href={`/danh-muc/${category.slug}`} className="hover:text-[#0A4396]">
            {category.name}
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#111827]">{product.name}</span>
        </nav>

        <section className="grid gap-6 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl bg-[#F5F7FA]">
              <SafeProductImage
                src={primaryImage}
                alt={product.name}
                categoryKey={category.slug}
                loading="eager"
                imgClassName="aspect-square w-full object-cover"
                placeholderClassName="flex aspect-square w-full items-center justify-center"
                iconClassName="h-16 w-16 text-[#94A3B8]"
              />
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-5 lg:col-span-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#EBF3FF] px-3 py-1 text-xs font-semibold text-[#0A4396]">
                  {isStudentShop
                    ? "Shop Sinh viên LHU"
                    : isPartnerFood
                      ? "Quán đối tác · 0% đội giá"
                      : "Kho LHU · Có sẵn"}
                </span>
                <span className="rounded-full border border-[#E5E7EB] bg-[#F5F7FA] px-3 py-1 text-xs font-medium text-[#64748B]">
                  {visual.label}
                </span>
              </div>

              <h1 className="text-2xl font-bold leading-tight text-[#111827] sm:text-3xl">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-baseline gap-3">
                <span className="tabular-nums text-3xl font-bold text-[#0A4396]">
                  {formatVnd(product.base_price)}
                </span>
                <ProductRatingPill reviews={reviews} />
              </div>

              <p className="text-sm leading-relaxed text-[#64748B]">
                {product.description ??
                  "Sản phẩm được tuyển chọn dành riêng cho cộng đồng Đại học Lạc Hồng, giao nhanh theo đợt tới 9 cơ sở."}
              </p>

              <Link
                href={`/quan/${vendor.slug ?? vendor.id}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5 transition hover:border-[#0A4396]"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    {isStudentShop ? "Gian hàng Sinh viên LHU" : "Cung cấp bởi"}
                  </p>
                  <p className="truncate text-sm font-bold text-[#111827]">{vendor.name}</p>
                </div>
                <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#0A4396]">
                  Xem quán →
                </span>
              </Link>
            </div>

            <ProductDetailPurchase product={product} />
          </div>
        </section>

        <ProductReviewsSection reviews={reviews} />

        {related_products.length > 0 && (
          <section className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5">
            <h2 className="text-lg font-bold text-[#111827]">Sản phẩm cùng ngành hàng</h2>
            <InteractiveProductGrid products={related_products} categories={[category]} />
          </section>
        )}
      </div>
    </StudentShopFlagGate>
  );
}
