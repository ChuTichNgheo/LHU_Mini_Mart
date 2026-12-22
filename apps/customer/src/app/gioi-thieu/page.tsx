import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { buildBreadcrumbSchema, buildOrganizationSchema } from "@/lib/json-ld";
import { getSiteUrl } from "@/lib/seo-server";

export const metadata: Metadata = {
  title: "Giới thiệu LHU Mini Mart — Siêu thị & Đồ ăn Sinh viên LHU",
  description:
    "Tìm hiểu mô hình LHU Mini Mart phục vụ cộng đồng Đại học Lạc Hồng: cơm quán đối tác 0% đội giá, kho tiện ích nội bộ và giao đợt tới 9 cơ sở.",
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

      <header className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
        <span className="inline-flex rounded-full bg-[#EBF3FF] px-3 py-1 text-xs font-semibold text-[#0A4396]">
          Về LHU Mini Mart
        </span>
        <h1 className="mt-3 text-2xl font-bold text-[#111827] sm:text-3xl">
          LHU Mini Mart — Siêu thị &amp; Đồ ăn Sinh viên ĐH Lạc Hồng
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
          Sinh ra từ nhu cầu thật của sinh viên &amp; giảng viên LHU tại Biên Hòa: ăn ngon giá gốc
          không phải chen chúc giữa nắng trưa và mua nhanh đồ dùng học tập trước giờ vào lớp.
        </p>
      </header>

      <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 text-sm leading-relaxed text-[#64748B]">
        <h2 className="text-lg font-bold text-[#111827]">
          Cam kết Minh bạch cho Cộng đồng LHU
        </h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-[#111827]">Quán đối tác quanh LHU (0% đội giá):</strong> Giữ
            đúng giá bán tại quán, gom chuyến theo đợt để tối ưu chi phí giao nhận cho sinh viên.
          </li>
          <li>
            <strong className="text-[#111827]">Kho bán lẻ LHU Mini Mart:</strong> Nước uống ướp
            lạnh, đồ ăn vặt và đồ dùng học tập/phòng thi (bút bi, bút chì 2B, giấy thi A4) luôn sẵn
            hàng ghép chung mọi đợt.
          </li>
          <li>
            <strong className="text-[#111827]">Nhận hàng 15 giây tại Trạm Ngăn A–F:</strong> Dùng
            mã 4 ký tự bảo mật, tuyệt đối không in MSSV hay số điện thoại lên tem giấy.
          </li>
        </ul>

        <div className="flex flex-wrap gap-2 pt-2">
          <Link
            href="/"
            className="rounded-full bg-[#0A4396] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#08357A]"
          >
            Khám phá thực đơn hôm nay
          </Link>
          <Link
            href="/chinh-sach-giao-hang"
            className="rounded-full border border-[#E5E7EB] bg-white px-5 py-2.5 text-xs font-semibold text-[#111827] hover:border-[#0A4396]"
          >
            Xem chính sách giao nhận →
          </Link>
        </div>
      </div>
    </article>
  );
}
