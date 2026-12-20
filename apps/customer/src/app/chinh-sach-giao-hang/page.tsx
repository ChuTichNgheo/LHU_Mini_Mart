import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { buildBreadcrumbSchema } from "@/lib/json-ld";
import { getSiteUrl } from "@/lib/seo-server";

export const metadata: Metadata = {
  title: "Chính sách Giao hàng Theo đợt & Trạm Ngăn A–F LHU",
  description:
    "Biểu phí giao theo đợt minh bạch từ 3.000đ tới 9 cơ sở Đại học Lạc Hồng, cơ chế nhận hàng Trạm Ngăn A–F và Tự giao sân trường 0đ ship.",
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

      <header className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6">
        <span className="font-mono-code rounded-md border border-[#D8E2EE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#52607A]">
          [POLICY // GIAO NHẬN THEO ĐỢT]
        </span>
        <h1 className="font-display mt-3 text-2xl font-extrabold text-[#16213E] sm:text-3xl">
          Chính sách Giao hàng &amp; Trạm Ngăn A–F
        </h1>
        <p className="mt-2 text-sm text-[#52607A]">
          Tối ưu chi phí cho sinh viên bằng mô hình gom chuyến theo khung giờ học tại 9 cơ sở LHU.
        </p>
      </header>

      <div className="clay-surface space-y-4 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6 text-sm leading-relaxed text-[#52607A]">
        <h2 className="font-display text-lg font-extrabold text-[#16213E]">
          1. Biểu phí giao hàng minh bạch
        </h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="text-[#16213E]">Đơn tiêu chuẩn (Trạm Ngăn A–F):</strong> Chỉ{" "}
            <strong className="font-mono-code text-[#D85A2A]">3.000đ</strong> cho đơn đầu tiên;
            +2.000đ khi thêm món cùng quán; +3.000đ khi ghép thêm quán đối tác khác.
          </li>
          <li>
            <strong className="text-[#16213E]">Ghép hàng Kho LHU:</strong> Mua thêm nước uống,
            snack hoặc bút giấy từ Kho LHU cùng đơn giúp tiết kiệm tối đa phí vận chuyển.
          </li>
          <li>
            <strong className="text-[#16213E]">Tự giao sân trường (Shop Sinh viên LHU):</strong>{" "}
            <strong className="font-mono-code text-[#1F7A72]">0đ phí ship</strong> với cơ chế xác
            nhận 2 chiều giữa người bán &amp; người mua ngay trong khuôn viên trường.
          </li>
        </ul>

        <h2 className="font-display pt-2 text-lg font-extrabold text-[#16213E]">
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
            className="rounded-full bg-[#16213E] px-4 py-2 text-xs font-bold text-[#FAF9F5] hover:bg-[#D85A2A]"
          >
            Xem danh sách 9 cơ sở LHU →
          </Link>
        </div>
      </div>
    </article>
  );
}
