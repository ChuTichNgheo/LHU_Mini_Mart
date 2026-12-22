import { Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { StudentShopFlagGate } from "@/features/blog/blog-flag-gate";
import { FALLBACK_CATEGORIES } from "@/features/products/fallback-catalog-data";
import { InteractiveProductGrid } from "@/features/seo/interactive-product-grid";
import { buildBreadcrumbSchema, buildLocalBusinessSchema } from "@/lib/json-ld";
import { fetchSitemapEntities, fetchVendorDetailBySlug, getSiteUrl } from "@/lib/seo-server";

export const revalidate = 60;
export const dynamicParams = true;

interface VendorPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  const { vendors } = await fetchSitemapEntities();
  return vendors.map((v) => ({ slug: v.slug ?? v.id }));
}

export async function generateMetadata({ params }: VendorPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchVendorDetailBySlug(slug);
  if (!data) {
    return {
      title: "Không tìm thấy quán / gian hàng",
      robots: { index: false, follow: false },
    };
  }

  const { vendor } = data.detail;
  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/quan/${vendor.slug ?? vendor.id}`;
  const tag =
    vendor.vendor_type === "STUDENT_SHOP"
      ? "Góc Shop Sinh viên LHU"
      : vendor.vendor_type === "LHU_INTERNAL"
        ? "Kho Bán lẻ LHU"
        : "Quán Đối tác 0% đội giá";
  const title = `${vendor.name} — ${tag}`;
  const description =
    vendor.story ??
    `Đặt món trực tiếp từ ${vendor.name} giao tới 9 cơ sở Đại học Lạc Hồng qua LHU Mini Mart.`;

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

export default async function VendorPage({ params }: VendorPageProps) {
  const { slug } = await params;
  const data = await fetchVendorDetailBySlug(slug);
  if (!data) notFound();

  const { detail, products } = data;
  const { vendor, is_verified_partner } = detail;
  const siteUrl = getSiteUrl();
  const isStudentShop = vendor.vendor_type === "STUDENT_SHOP";
  const isInternal = vendor.vendor_type === "LHU_INTERNAL";

  const breadcrumbs = [
    { name: "Trang chủ", url: siteUrl },
    { name: vendor.name, url: `${siteUrl}/quan/${vendor.slug ?? vendor.id}` },
  ];

  return (
    <StudentShopFlagGate isStudentShop={isStudentShop}>
      <div className="space-y-5">
        <JsonLd
          data={[
            buildLocalBusinessSchema(siteUrl, { vendor }),
            buildBreadcrumbSchema(breadcrumbs),
          ]}
        />

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
          <Link href="/" className="hover:text-[#0A4396]">
            Trang chủ
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#111827]">{vendor.short_name}</span>
        </nav>

        <header className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#EBF3FF] px-3 py-0.5 text-xs font-semibold text-[#0A4396]">
                  {isStudentShop
                    ? "Shop Sinh viên LHU"
                    : isInternal
                      ? "Kho bán lẻ LHU"
                      : "Quán đối tác · 0% đội giá"}
                </span>
                {is_verified_partner && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    ✓ Đã xác minh LHU
                  </span>
                )}
                {vendor.student_faculty && (
                  <span className="rounded-full border border-[#E5E7EB] bg-[#F5F7FA] px-2.5 py-0.5 text-xs font-medium text-[#64748B]">
                    {vendor.student_faculty}
                  </span>
                )}
              </div>

              <h1 className="text-2xl font-bold text-[#111827] sm:text-3xl">{vendor.name}</h1>

              <p className="max-w-2xl text-sm leading-relaxed text-[#64748B]">
                {vendor.story ??
                  "Phục vụ cộng đồng sinh viên, giảng viên Đại học Lạc Hồng nhanh gọn, minh bạch giá gốc."}
              </p>

              <div className="flex flex-wrap gap-2 pt-1 text-xs font-medium">
                <span className="rounded-full border border-[#E5E7EB] bg-[#F5F7FA] px-3 py-1 text-[#111827]">
                  Trạm Ngăn A–F (3.000đ/đợt)
                </span>
              </div>
            </div>

            {vendor.cover_image_url ? (
              <img
                src={vendor.cover_image_url}
                alt={vendor.name}
                className="h-24 w-24 shrink-0 rounded-2xl border border-[#E5E7EB] object-cover sm:h-28 sm:w-28"
              />
            ) : (
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-[#EBF3FF] text-[#0A4396]">
                <Store className="h-9 w-9" strokeWidth={1.6} aria-hidden="true" />
              </div>
            )}
          </div>
        </header>

        <section className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <h2 className="text-lg font-bold text-[#111827]">
            Thực đơn &amp; Sản phẩm đang mở bán ({products.length})
          </h2>
          {products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F5F7FA] p-8 text-center">
              <p className="text-sm font-semibold text-[#111827]">
                Gian hàng đang chuẩn bị sản phẩm cho đợt mở bán tiếp theo.
              </p>
              <Link
                href="/"
                className="mt-3 inline-flex rounded-full bg-[#0A4396] px-4 py-2 text-xs font-semibold text-white hover:bg-[#08357A]"
              >
                Khám phá các quán khác
              </Link>
            </div>
          ) : (
            <InteractiveProductGrid products={products} categories={FALLBACK_CATEGORIES} />
          )}
        </section>
      </div>
    </StudentShopFlagGate>
  );
}
