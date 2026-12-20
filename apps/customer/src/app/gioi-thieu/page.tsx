import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { buildBreadcrumbSchema, buildOrganizationSchema } from "@/lib/json-ld";
import { getSiteUrl } from "@/lib/seo-server";

export const metadata: Metadata = {
  title: "Giới thiệu LHU Mini Mart — 0% Đội giá & Góc Khởi nghiệp Sinh viên",
  description:
    "Tìm hiểu mô hình LHU Mini Mart phục vụ cộng đồng Đại học Lạc Hồng: cơm quán đối tác 0% đội giá, kho tiện ích nội bộ và Góc Khởi nghiệp Sinh viên LHU.",
  alternates: { canonical: "/gioi-thieu" },
};

export default function AboutPage() {
  const siteUrl = getSiteUrl();
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <JsonLd
        data={[
          buildOrganizationSchema(siteUrl),
          buildBreadcrumbSchema([
            { name: "Trang chủ", url: siteUrl },
            { name: "Giới thiệu", url: `${siteUrl}/gioi-thieu` },
          ]),
        ]}
      />

      <header className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6">
        <span className="font-mono-code rounded-md border border-[#D8E2EE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#52607A]">
          [E-E-A-T // VỀ CHÚNG TÔI]
        </span>
        <h1 className="font-display mt-3 text-2xl font-extrabold text-[#16213E] sm:text-3xl">
          LHU Mini Mart — Sàn Thương mại Nội bộ cho Cộng đồng ĐH Lạc Hồng
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#52607A]">
          Sinh ra từ nhu cầu thật của sinh viên &amp; giảng viên LHU tại Biên Hòa: ăn ngon giá gốc
          không phải chen chúc giữa nắng trưa, mua gấp bút giấy trước giờ thi và mở gian hàng khởi
          nghiệp ngay trong sân trường.
        </p>
      </header>

      <div className="clay-surface space-y-4 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6 text-sm leading-relaxed text-[#52607A]">
        <h2 className="font-display text-lg font-extrabold text-[#16213E]">
          3 Nguồn hàng Minh bạch trên 1 Nền tảng
        </h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-[#16213E]">Quán đối tác quanh LHU (0% đội giá):</strong> Giữ
            đúng giá bán tại quán; quán chỉ chia sẻ 5% hoa hồng vận hành cuối đợt để sinh viên không
            bao giờ bị đội giá 25–35% như các app giao đồ ăn đại trà.
          </li>
          <li>
            <strong className="text-[#16213E]">Kho bán lẻ LHU Mini Mart:</strong> Nước uống ướp
            lạnh, đồ ăn vặt và bộ cứu nguy phòng thi (bút bi, bút chì 2B, giấy thi A4) luôn sẵn hàng
            ghép chung mọi đợt.
          </li>
          <li>
            <strong className="text-[#16213E]">Góc Khởi nghiệp / Shop Sinh viên LHU:</strong> Sân
            chơi kiểm duyệt cho sinh viên LHU bán đồ handmade, đồ ăn nhà làm, giáo trình cũ — hỗ trợ
            cả Trạm Ngăn A–F (3.000đ) lẫn tự giao sân trường 0đ ship.
          </li>
        </ul>

        <div className="flex flex-wrap gap-2 pt-2">
          <Link
            href="/"
            className="rounded-full bg-[#16213E] px-4 py-2 text-xs font-bold text-[#FAF9F5] hover:bg-[#D85A2A]"
          >
            Khám phá thực đơn hôm nay
          </Link>
          <Link
            href="/chinh-sach-giao-hang"
            className="rounded-full border border-[#D8E2EE] bg-white px-4 py-2 text-xs font-bold text-[#16213E]"
          >
            Xem chính sách giao nhận →
          </Link>
        </div>
      </div>
    </article>
  );
}
