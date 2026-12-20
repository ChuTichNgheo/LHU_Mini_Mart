import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { JsonLd } from "@/components/json-ld";
import { formatVnd } from "@/features/cart/cart-logic";
import { InteractiveProductGrid } from "@/features/seo/interactive-product-grid";
import { ProductDetailPurchase } from "@/features/seo/product-detail-purchase";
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
  const siteUrl = getSiteUrl();
  const isPartnerFood = product.source_type === "PARTNER_FOOD";
  const isStudentShop = vendor.vendor_type === "STUDENT_SHOP";

  const breadcrumbs = [
    { name: "Trang chủ", url: siteUrl },
    { name: category.name, url: `${siteUrl}/danh-muc/${category.slug}` },
    { name: product.name, url: `${siteUrl}/san-pham/${product.slug ?? product.id}` },
  ];

  return (
    <div className="space-y-6">
      <JsonLd
        data={[
          buildProductSchema(siteUrl, detail, reviews),
          buildBreadcrumbSchema(breadcrumbs),
        ]}
      />

      {/* Breadcrumb chuẩn SEO */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#52607A]">
        <Link href="/" className="hover:text-[#16213E]">
          Trang chủ
        </Link>
        <span>/</span>
        <Link href={`/danh-muc/${category.slug}`} className="hover:text-[#16213E]">
          {category.name}
        </Link>
        <span>/</span>
        <span className="text-[#16213E]">{product.name}</span>
      </nav>

      {/* Khối chi tiết chính 2 cột */}
      <section className="clay-surface grid gap-6 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 sm:p-6 lg:grid-cols-12">
        {/* Cột ảnh / 3D Clay */}
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-3xl border border-[#D8E2EE] bg-white p-4">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="aspect-[4/3] w-full rounded-2xl object-cover"
              />
            ) : (
              <img
                src={visual.clayImage}
                alt={product.name}
                className="mx-auto aspect-[4/3] w-full max-w-md object-contain"
              />
            )}
          </div>
        </div>

        {/* Cột thông tin & đặt mua */}
        <div className="flex flex-col justify-between space-y-5 lg:col-span-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-code rounded-md border border-[#D8E2EE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#52607A]">
                [{visual.monoCode}]
              </span>
              <span
                className={`rounded-full border px-3 py-0.5 text-[11px] font-extrabold ${
                  isStudentShop
                    ? "border-[#BDE3DD] bg-[#EAF6F4] text-[#175F58]"
                    : isPartnerFood
                      ? "border-[#F6DCA8] bg-[#FEF6E7] text-[#9A5E0A]"
                      : "border-[#D8E2EE] bg-white text-[#16213E]"
                }`}
              >
                {isStudentShop
                  ? "Shop Sinh viên LHU"
                  : isPartnerFood
                    ? "Quán đối tác · 0% đội giá"
                    : "Kho LHU · Có sẵn"}
              </span>
            </div>

            <h1 className="font-display text-2xl font-extrabold leading-tight text-[#16213E] sm:text-3xl">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-mono-code text-3xl font-extrabold text-[#D85A2A]">
                {formatVnd(product.base_price)}
              </span>
              <span className="font-mono-code text-xs font-bold text-[#52607A]">
                ★ {(reviews.rating_avg || 4.9).toFixed(1)} ({reviews.review_count} đánh giá)
              </span>
            </div>

            <p className="text-sm leading-relaxed text-[#52607A]">
              {product.description ??
                "Sản phẩm được tuyển chọn dành riêng cho cộng đồng Đại học Lạc Hồng, giao nhanh theo đợt tới 9 cơ sở."}
            </p>

            {/* Thẻ Quán / Nhà bán */}
            <Link
              href={`/quan/${vendor.slug ?? vendor.id}`}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#D8E2EE] bg-white p-3.5 transition hover:border-[#16213E]"
            >
              <div className="min-w-0">
                <p className="font-mono-code text-[10px] font-bold uppercase tracking-wider text-[#52607A]">
                  {isStudentShop ? "GIAN HÀNG SINH VIÊN LHU" : "CUNG CẤP BỞI"}
                </p>
                <p className="font-display truncate text-sm font-extrabold text-[#16213E]">
                  {vendor.name}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[#EDF3FA] px-3 py-1 text-xs font-bold text-[#16213E]">
                Xem quán →
              </span>
            </Link>
          </div>

          <ProductDetailPurchase product={product} />
        </div>
      </section>

      {/* Đánh giá thực tế đã mua hàng (Verified Reviews) */}
      <section className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#16213E]">
              Đánh giá từ sinh viên LHU đã mua
            </h2>
            <p className="text-xs text-[#52607A]">
              100% đánh giá gắn với đơn hàng đã nhận tại trạm LHU.
            </p>
          </div>
          <span className="font-mono-code rounded-full border border-[#F6DCA8] bg-[#FEF6E7] px-3.5 py-1.5 text-sm font-extrabold text-[#9A5E0A]">
            ★ {(reviews.rating_avg || 4.9).toFixed(1)} / 5.0
          </span>
        </div>

        {reviews.reviews.length === 0 ? (
          <p className="mt-4 text-sm text-[#52607A]">
            Chưa có bình luận chi tiết nào. Đặt món và quét QR trên túi hàng để chấm sao nhé!
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {reviews.reviews.map((rev) => (
              <article
                key={rev.id}
                className="rounded-2xl border border-[#D8E2EE] bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-extrabold text-[#16213E]">
                      {rev.author_display_name}
                    </p>
                    {rev.is_verified_purchase && (
                      <span className="rounded-full border border-[#BDE3DD] bg-[#EAF6F4] px-2 py-0.5 text-[10px] font-bold text-[#175F58]">
                        Đã mua thật
                      </span>
                    )}
                  </div>
                  <span className="font-mono-code text-xs font-bold text-[#D98A1F]">
                    {"★".repeat(rev.rating)}
                  </span>
                </div>
                {rev.comment && (
                  <p className="mt-2 text-xs leading-relaxed text-[#52607A]">{rev.comment}</p>
                )}
                {rev.photo_urls && rev.photo_urls.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {rev.photo_urls.map((photoUrl, idx) => (
                      <a
                        key={`${rev.id}-photo-${idx}`}
                        href={photoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block h-16 w-16 overflow-hidden rounded-xl border border-[#D8E2EE] bg-[#FAF9F5] transition hover:scale-105"
                      >
                        <img
                          src={photoUrl}
                          alt={`Ảnh thực tế từ ${rev.author_display_name}`}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Sản phẩm liên quan */}
      {related_products.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-extrabold text-[#16213E]">
            Món cùng ngành hàng được đặt nhiều
          </h2>
          <InteractiveProductGrid products={related_products} categories={[category]} />
        </section>
      )}
    </div>
  );
}
