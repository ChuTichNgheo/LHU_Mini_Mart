import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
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
      ? "Góc Khởi nghiệp Sinh viên LHU"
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
  const supportsMeetup = vendor.supported_fulfillment?.includes("CAMPUS_MEETUP");

  const breadcrumbs = [
    { name: "Trang chủ", url: siteUrl },
    { name: vendor.name, url: `${siteUrl}/quan/${vendor.slug ?? vendor.id}` },
  ];

  return (
    <div className="space-y-5">
      <JsonLd
        data={[
          buildLocalBusinessSchema(siteUrl, { vendor }),
          buildBreadcrumbSchema(breadcrumbs),
        ]}
      />

      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-semibold text-[#52607A]">
        <Link href="/" className="hover:text-[#16213E]">
          Trang chủ
        </Link>
        <span>/</span>
        <span className="text-[#16213E]">{vendor.short_name}</span>
      </nav>

      {/* Header Quán đối tác hoặc Shop Sinh viên LHU */}
      <header className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`font-mono-code rounded-md border px-2.5 py-0.5 text-[11px] font-bold ${
                  isStudentShop
                    ? "border-[#BDE3DD] bg-[#EAF6F4] text-[#175F58]"
                    : isInternal
                      ? "border-[#D8E2EE] bg-white text-[#16213E]"
                      : "border-[#F6DCA8] bg-[#FEF6E7] text-[#9A5E0A]"
                }`}
              >
                {isStudentShop
                  ? "[STUDENT_SHOP // GÓC SINH VIÊN LHU]"
                  : isInternal
                    ? "[LHU_RETAIL // KHO NỘI BỘ]"
                    : "[PARTNER_FOOD // 0% ĐỘI GIÁ]"}
              </span>
              {is_verified_partner && (
                <span className="rounded-full bg-[#EAF6F4] px-2.5 py-0.5 text-[11px] font-extrabold text-[#175F58]">
                  ✓ Đã xác minh LHU
                </span>
              )}
              {vendor.student_faculty && (
                <span className="rounded-full border border-[#D8E2EE] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#52607A]">
                  {vendor.student_faculty}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl font-extrabold text-[#16213E] sm:text-3xl">
              {vendor.name}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-[#52607A]">
              {vendor.story ??
                "Phục vụ cộng đồng sinh viên, giảng viên Đại học Lạc Hồng nhanh gọn, minh bạch giá gốc."}
            </p>

            <div className="flex flex-wrap gap-2 pt-1 text-xs font-bold">
              <span className="rounded-full border border-[#D8E2EE] bg-white px-3 py-1 text-[#16213E]">
                Trạm Ngăn A–F (3.000đ/đợt)
              </span>
              {supportsMeetup && (
                <span className="rounded-full border border-[#BDE3DD] bg-[#EAF6F4] px-3 py-1 text-[#175F58]">
                  Tự giao sân trường LHU (0đ ship · xác nhận 2 chiều)
                </span>
              )}
            </div>
          </div>

          <img
            src={vendor.cover_image_url || "/images/clay/food.jpg"}
            alt={vendor.name}
            className="h-28 w-28 shrink-0 rounded-2xl border border-[#D8E2EE] bg-white object-contain p-1 sm:h-32 sm:w-32"
          />
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-extrabold text-[#16213E]">
          Thực đơn &amp; Sản phẩm đang mở bán ({products.length})
        </h2>
        {products.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#C2D1E3] bg-[#FAF9F5] p-8 text-center">
            <p className="text-sm font-bold text-[#16213E]">
              Gian hàng đang chuẩn bị sản phẩm cho đợt mở bán tiếp theo.
            </p>
            <Link
              href="/"
              className="mt-3 inline-flex rounded-full bg-[#16213E] px-4 py-2 text-xs font-bold text-[#FAF9F5]"
            >
              Khám phá các quán khác
            </Link>
          </div>
        ) : (
          <InteractiveProductGrid products={products} categories={FALLBACK_CATEGORIES} />
        )}
      </section>
    </div>
  );
}
