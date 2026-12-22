import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { buildBreadcrumbSchema, buildFaqSchema } from "@/lib/json-ld";
import { getSiteUrl } from "@/lib/seo-server";

export const metadata: Metadata = {
  title: "Hướng dẫn Đặt hàng & Nhận hàng tại Trạm A–F — LHU Mini Mart",
  description:
    "Hướng dẫn từng bước đặt cơm giá gốc, thanh toán VietQR 24/7 và nhận hàng nhanh tại Trạm Ngăn A–F Đại học Lạc Hồng.",
  alternates: { canonical: "/huong-dan-mua-hang" },
};

export default function BuyingGuidePage() {
  const siteUrl = getSiteUrl();
  const faqs = [
    {
      question: "Không có email @lhu.edu.vn có đặt hàng được không?",
      answer:
        "Được! Bạn có thể duyệt và thêm giỏ tự do, sau đó đăng nhập bằng email @lhu.edu.vn hoặc email đã đăng ký kèm số điện thoại liên hệ.",
    },
    {
      question: "Thanh toán VietQR mất bao lâu để xác nhận?",
      answer:
        "Hệ thống tự động xác nhận sau 3–10 giây khi chuyển khoản đúng nội dung, đồng thời mở ngay phiếu nhận hàng mã 4 ký tự.",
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

      <header className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
        <span className="inline-flex rounded-full bg-[#EBF3FF] px-3 py-1 text-xs font-semibold text-[#0A4396]">
          Hướng dẫn nhanh
        </span>
        <h1 className="mt-3 text-2xl font-bold text-[#111827] sm:text-3xl">
          Hướng dẫn Đặt đồ &amp; Nhận hàng tại Trạm Ngăn A–F
        </h1>
      </header>

      <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 text-sm leading-relaxed text-[#64748B]">
        <ol className="list-decimal space-y-2.5 pl-5">
          <li>
            <strong className="text-[#111827]">Bước 1 — Chọn cơ sở nhận hàng:</strong> Chọn đúng cơ
            sở LHU bạn đang học (CS 1–6, D, K, T) ngay thanh trên cùng.
          </li>
          <li>
            <strong className="text-[#111827]">Bước 2 — Chọn món &amp; Ghi chú:</strong> Bấm nút{" "}
            <strong className="text-[#111827]">+</strong> để thêm nhanh hoặc mở thẻ sản phẩm chọn
            ghi chú như <em>Không hành / Ít cơm / Ít đá</em>.
          </li>
          <li>
            <strong className="text-[#111827]">Bước 3 — Thanh toán nhanh:</strong> Chọn Chuyển khoản
            VietQR 24/7 hoặc Tiền mặt khi nhận tại Trạm Ngăn A–F.
          </li>
          <li>
            <strong className="text-[#111827]">Bước 4 — Đọc mã B482 tại Ngăn A–F:</strong> Mở phiếu
            nhận hàng trong mục Đơn hàng, đọc mã 4 ký tự + PIN để lấy hàng trong 15 giây.
          </li>
        </ol>

        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex rounded-full bg-[#0A4396] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#08357A]"
          >
            Bắt đầu đặt món ngay →
          </Link>
        </div>
      </div>
    </article>
  );
}
