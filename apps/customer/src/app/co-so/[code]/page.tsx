import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { CampusSelectButton } from "@/features/seo/campus-select-button";
import { InteractiveProductGrid } from "@/features/seo/interactive-product-grid";
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildLocalBusinessSchema,
  type FaqItem,
} from "@/lib/json-ld";
import { fetchCampusPageData, fetchSitemapEntities, getSiteUrl } from "@/lib/seo-server";

export const dynamic = "force-dynamic";
export const dynamicParams = true;

interface CampusPageProps {
  params: Promise<{ code: string }>;
}

export async function generateStaticParams(): Promise<Array<{ code: string }>> {
  const { campuses } = await fetchSitemapEntities();
  return campuses.map((c) => ({ code: c.short_code.toLowerCase() }));
}

export async function generateMetadata({ params }: CampusPageProps): Promise<Metadata> {
  const { code } = await params;
  const data = await fetchCampusPageData(code);
  if (!data) {
    return {
      title: "Không tìm thấy cơ sở LHU",
      robots: { index: false, follow: false },
    };
  }

  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/co-so/${data.campus.short_code.toLowerCase()}`;
  const title = `Đặt đồ ăn & Tiện ích tại Cơ sở ${data.campus.short_code} — ${data.campus.name}`;
  const description = `Giao cơm giá gốc 0% đội giá, nước uống & đồ phòng thi tại Trạm Ngăn A–F ${data.campus.name}, Đại học Lạc Hồng. Phí ship chỉ từ 3.000đ/đợt.`;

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

export default async function CampusPage({ params }: CampusPageProps) {
  const { code } = await params;
  const data = await fetchCampusPageData(code);
  if (!data) notFound();

  const { campus, allCampuses, slots, featuredProducts, categories } = data;
  const siteUrl = getSiteUrl();
  const isActive = campus.status === "ACTIVE";
  const activeSlot = slots.find((s) => s.is_active) ?? slots[0];

  const faqs: FaqItem[] = [
    {
      question: `Trạm nhận hàng LHU Mini Mart tại Cơ sở ${campus.short_code} nằm ở đâu?`,
      answer: `Trạm Ngăn A–F đặt ngay khu vực cổng chính ${campus.name}. Khi tới giờ nhận hàng, bạn chỉ cần mở mã 4 ký tự (VD: B482) và đến đúng ngăn A–F để nhận trong 15 giây.`,
    },
    {
      question: `Phí giao hàng tới Cơ sở ${campus.short_code} bao nhiêu?`,
      answer:
        "Phí giao theo đợt siêu tiết kiệm cho sinh viên: chỉ 3.000đ cho đơn đầu tiên, +2.000đ nếu thêm món cùng quán và không tăng phí khi ghép thêm đồ từ Kho LHU.",
    },
    {
      question: "Nếu đang kẹt tiết không xuống trạm đúng giờ thì sao?",
      answer:
        "Bạn có thể bật tùy chọn Giao điểm dự phòng khi thanh toán. Shipper sẽ chụp ảnh vị trí đặt túi an toàn (tuyệt đối không lộ mặt hay MSSV).",
    },
  ];

  const breadcrumbs = [
    { name: "Trang chủ", url: siteUrl },
    { name: `Cơ sở ${campus.short_code}`, url: `${siteUrl}/co-so/${campus.short_code.toLowerCase()}` },
  ];

  return (
    <div className="space-y-6">
      <JsonLd
        data={[
          buildLocalBusinessSchema(siteUrl, { campus }),
          buildFaqSchema(faqs),
          buildBreadcrumbSchema(breadcrumbs),
        ]}
      />

      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
        <Link href="/" className="hover:text-[#0A4396]">
          Trang chủ
        </Link>
        <span>/</span>
        <span className="font-semibold text-[#111827]">Cơ sở {campus.short_code}</span>
      </nav>

      <header className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#EBF3FF] px-3 py-0.5 text-xs font-semibold text-[#0A4396]">
                Cơ sở {campus.short_code}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isActive
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-[#F5F7FA] text-[#64748B]"
                }`}
              >
                {isActive
                  ? "Đang mở phục vụ"
                  : campus.status === "COMING_SOON"
                    ? "Tạm khóa · Sắp mở"
                    : "Tạm khóa"}
              </span>
            </div>

            <h1 className="text-2xl font-bold text-[#111827] sm:text-3xl">
              {campus.name} — Trạm Ngăn A–F
            </h1>
            <p className="max-w-2xl text-sm text-[#64748B]">
              Đặt đồ ăn giá gốc tại quán, nước uống ướp lạnh và đồ dùng học tập giao theo đợt{" "}
              <strong className="text-[#111827]">
                {activeSlot
                  ? `${activeSlot.label} (khóa ${activeSlot.order_cutoff_at} · nhận ${activeSlot.pickup_start_at}–${activeSlot.pickup_end_at})`
                  : "trưa hằng ngày"}
              </strong>
              .
            </p>
          </div>

          <CampusSelectButton
            campusId={campus.id}
            campusShortCode={campus.short_code}
            disabled={!isActive}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#E5E7EB] pt-4">
          {allCampuses.map((c) => {
            const current = c.id === campus.id;
            return (
              <Link
                key={c.id}
                href={`/co-so/${c.short_code.toLowerCase()}`}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  current
                    ? "border-[#0A4396] bg-[#0A4396] text-white"
                    : "border-[#E5E7EB] bg-white text-[#64748B] hover:border-[#0A4396] hover:text-[#0A4396]"
                }`}
              >
                CS {c.short_code}
              </Link>
            );
          })}
        </div>
      </header>

      <section className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-lg font-bold text-[#111827]">
          Món đặt nhiều tại Cơ sở {campus.short_code}
        </h2>
        <InteractiveProductGrid products={featuredProducts} categories={categories} />
      </section>

      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#111827]">
          Câu hỏi thường gặp tại Cơ sở {campus.short_code}
        </h2>
        <div className="mt-4 space-y-3">
          {faqs.map((faq) => (
            <div key={faq.question} className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-4">
              <h3 className="text-sm font-bold text-[#111827]">{faq.question}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">{faq.answer}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
