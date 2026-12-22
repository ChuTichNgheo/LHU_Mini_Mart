import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { buildBreadcrumbSchema } from "@/lib/json-ld";
import { getSiteUrl } from "@/lib/seo-server";

export const metadata: Metadata = {
  title: "Chính sách Giao hàng Theo đợt & Trạm Ngăn A–F LHU",
  description:
    "Biểu phí giao theo đợt minh bạch từ 3.000đ tới 9 cơ sở Đại học Lạc Hồng và cơ chế nhận hàng Trạm Ngăn A–F.",
  alternates: { canonical: "/chinh-sach-giao-hang" },
};

export default function ShippingPolicyPage() {
  const siteUrl = getSiteUrl();
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Trang chủ", url: siteUrl },
          { name: "Chính sách giao hàng", url: `${siteUrl}/chinh-sach-giao-hang` },
        ])}
      />

      <header className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
        <span className="inline-flex rounded-full bg-[#EBF3FF] px-3 py-1 text-xs font-semibold text-[#0A4396]">
          Chính sách giao nhận
        </span>
        <h1 className="mt-3 text-2xl font-bold text-[#111827] sm:text-3xl">
          Chính sách Giao hàng &amp; Trạm Ngăn A–F
        </h1>
        <p className="mt-2 text-sm text-[#64748B]">
          Tối ưu chi phí cho sinh viên bằng mô hình gom chuyến theo khung giờ học tại 9 cơ sở LHU.
        </p>
      </header>

      <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 text-sm leading-relaxed text-[#64748B]">
        <h2 className="text-lg font-bold text-[#111827]">1. Biểu phí giao hàng minh bạch</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="text-[#111827]">Đơn tiêu chuẩn (Trạm Ngăn A–F):</strong> Chỉ{" "}
            <strong className="tabular-nums text-[#0A4396]">3.000đ</strong> cho đơn đầu tiên;
            +2.000đ khi thêm món cùng quán; +3.000đ khi ghép thêm quán đối tác khác.
          </li>
          <li>
            <strong className="text-[#111827]">Ghép hàng Kho LHU:</strong> Mua thêm nước uống,
            snack hoặc bút giấy từ Kho LHU cùng đơn giúp tiết kiệm tối đa phí vận chuyển.
          </li>
        </ul>

        <h2 className="pt-2 text-lg font-bold text-[#111827]">
          2. Quy định quá giờ nhận &amp; Điểm dự phòng
        </h2>
        <p>
          Nếu bạn kẹt tiết học không thể xuống Trạm Ngăn A–F trong khung giờ phát hàng, hãy bật tùy
          chọn <em>Giao điểm dự phòng</em> khi đặt đơn. Shipper sẽ đặt túi tại vị trí an toàn và
          chụp ảnh xác nhận (tuyệt đối không chụp mặt người nhận hay thông tin MSSV).
        </p>

        <div className="pt-2">
          <Link
            href="/co-so/3"
            className="inline-flex rounded-full bg-[#0A4396] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#08357A]"
          >
            Xem danh sách 9 cơ sở LHU →
          </Link>
        </div>
      </div>
    </article>
  );
}
