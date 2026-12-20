import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { buildBreadcrumbSchema, buildFaqSchema } from "@/lib/json-ld";
import { getSiteUrl } from "@/lib/seo-server";

export const metadata: Metadata = {
  title: "Hướng dẫn Mua hàng 4 Chạm & Nhận hàng Mã B482 — LHU Mini Mart",
  description:
    "Hướng dẫn từng bước đặt cơm giá gốc, thanh toán VietQR 24/7 và nhận hàng siêu nhanh trong 15 giây tại Trạm Ngăn A–F Đại học Lạc Hồng.",
  alternates: { canonical: "/huong-dan-mua-hang" },
};

export default function BuyingGuidePage() {
  const siteUrl = getSiteUrl();
  const faqs = [
    {
      question: "Không có email @lhu.edu.vn có đặt hàng được không?",
      answer:
        "Được! Bạn có thể duyệt và thêm giỏ tự do, sau đó đăng nhập 1 chạm bằng email @lhu.edu.vn hoặc Gmail thường kèm số điện thoại liên hệ.",
    },
    {
      question: "Thanh toán VietQR mất bao lâu để xác nhận?",
      answer:
        "Hệ thống tự động xác nhận ngay lập tức (thường trong 3–10 giây) sau khi chuyển khoản đúng nội dung, đồng thời mở ngay thẻ Boarding Pass mã 4 ký tự.",
    },
  ];

  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <JsonLd
        data={[
          buildFaqSchema(faqs),
          buildBreadcrumbSchema([
            { name: "Trang chủ", url: siteUrl },
            { name: "Hướng dẫn mua hàng", url: `${siteUrl}/huong-dan-mua-hang` },
          ]),
        ]}
      />

      <header className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6">
        <span className="font-mono-code rounded-md border border-[#F6DCA8] bg-[#FEF6E7] px-2.5 py-1 text-[11px] font-bold text-[#9A5E0A]">
          [GUIDE // 4 CHẠM HOÀN TẤT]
        </span>
        <h1 className="font-display mt-3 text-2xl font-extrabold text-[#16213E] sm:text-3xl">
          Hướng dẫn Đặt đồ 4 Chạm &amp; Nhận hàng tại Trạm A–F
        </h1>
      </header>

      <div className="clay-surface space-y-4 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6 text-sm leading-relaxed text-[#52607A]">
        <ol className="list-decimal space-y-2.5 pl-5">
          <li>
            <strong className="text-[#16213E]">Chạm 1 — Chọn cơ sở nhận hàng:</strong> Chọn đúng cơ
            sở LHU bạn đang học (CS 1–6, D, K, T) ngay thanh trên cùng.
          </li>
          <li>
            <strong className="text-[#16213E]">Chạm 2 — Chọn món &amp; Chip ghi chú:</strong> Bấm{" "}
            <strong className="text-[#D85A2A]">+</strong> để thêm nhanh hoặc mở Quick-Sheet bấm chip{" "}
            <em>Không hành / Ít cơm / Ít đá</em> trong 1 chạm.
          </li>
          <li>
            <strong className="text-[#16213E]">Chạm 3 — Áp Coupon &amp; Thanh toán:</strong> Chọn mã
            ưu đãi sinh viên, chọn Chuyển khoản VietQR 24/7 hoặc Tiền mặt tại trạm.
          </li>
          <li>
            <strong className="text-[#16213E]">Chạm 4 — Đọc mã B482 tại Ngăn A–F:</strong> Mở thẻ
            Boarding Pass trong mục Đơn hàng, đọc mã 4 ký tự + PIN phụ để lấy hàng trong 15 giây.
          </li>
        </ol>

        <div className="pt-2">
          <Link
            href="/"
            className="rounded-full bg-[#D85A2A] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#BF481C]"
          >
            Bắt đầu đặt món ngay →
          </Link>
        </div>
      </div>
    </article>
  );
}
