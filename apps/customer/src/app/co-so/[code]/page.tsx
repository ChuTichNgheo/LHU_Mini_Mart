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

export const revalidate = 60;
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
        "Phí giao theo đợt cực rẻ cho sinh viên: chỉ 3.000đ cho đơn đầu tiên, +2.000đ nếu thêm món cùng quán và không tăng phí khi ghép thêm đồ từ Kho LHU.",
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

      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-semibold text-[#52607A]">
        <Link href="/" className="hover:text-[#16213E]">
          Trang chủ
        </Link>
        <span>/</span>
        <span className="text-[#16213E]">Cơ sở {campus.short_code}</span>
      </nav>

      {/* Header Cơ sở */}
      <header className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-code rounded-md border border-[#D8E2EE] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#16213E]">
                [CAMPUS // CS_{campus.short_code}]
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                  isActive
                    ? "bg-[#EAF6F4] text-[#175F58]"
                    : "bg-[#F1EFE9] text-[#52607A]"
                }`}
              >
                {isActive ? "● Đang mở phục vụ" : "Sắp mở trạm"}
              </span>
            </div>

            <h1 className="font-display text-2xl font-extrabold text-[#16213E] sm:text-3xl">
              {campus.name} — Trạm Ngăn A–F
            </h1>
            <p className="max-w-2xl text-sm text-[#52607A]">
              Đặt đồ ăn giá gốc tại quán, nước uống ướp lạnh và đồ dùng phòng thi giao theo đợt{" "}
              <strong className="text-[#16213E]">
                {activeSlot
                  ? `${activeSlot.label} (khóa ${activeSlot.order_cutoff_at} · nhận ${activeSlot.pickup_start_at}–${activeSlot.pickup_end_at})`
                  : "11:30 hằng ngày"}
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

        {/* Chuyển nhanh giữa 9 cơ sở LHU */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#D8E2EE] pt-4">
          {allCampuses.map((c) => {
            const current = c.id === campus.id;
            return (
              <Link
                key={c.id}
                href={`/co-so/${c.short_code.toLowerCase()}`}
                className={`font-mono-code rounded-full border px-3 py-1 text-xs font-bold transition ${
                  current
                    ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5]"
                    : "border-[#D8E2EE] bg-white text-[#52607A] hover:border-[#16213E] hover:text-[#16213E]"
                }`}
              >
                CS {c.short_code}
              </Link>
            );
          })}
        </div>
      </header>

      {/* Món gợi ý quanh cơ sở */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-extrabold text-[#16213E]">
          Món đặt nhiều tại Cơ sở {campus.short_code}
        </h2>
        <InteractiveProductGrid products={featuredProducts} categories={categories} />
      </section>

      {/* FAQ giao nhận cơ sở */}
      <section className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-6">
        <h2 className="font-display text-lg font-extrabold text-[#16213E]">
          Câu hỏi thường gặp tại Cơ sở {campus.short_code}
        </h2>
        <div className="mt-4 space-y-3">
          {faqs.map((faq) => (
            <div key={faq.question} className="rounded-2xl border border-[#D8E2EE] bg-white p-4">
              <h3 className="font-display text-sm font-extrabold text-[#16213E]">{faq.question}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52607A]">{faq.answer}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
