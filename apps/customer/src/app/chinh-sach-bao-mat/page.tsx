import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import { buildBreadcrumbSchema } from "@/lib/json-ld";
import { getSiteUrl } from "@/lib/seo-server";

export const metadata: Metadata = {
  title: "Chính sách Bảo mật Privacy-by-Design — LHU Mini Mart",
  description:
    "Cam kết bảo vệ dữ liệu cá nhân theo Luật 91/2025/QH15: tuyệt đối không in MSSV, họ tên đầy đủ hay số điện thoại lên tem giấy dán túi hàng.",
  alternates: { canonical: "/chinh-sach-bao-mat" },
};

export default function PrivacyPolicyPage() {
  const siteUrl = getSiteUrl();
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Trang chủ", url: siteUrl },
          { name: "Chính sách bảo mật", url: `${siteUrl}/chinh-sach-bao-mat` },
        ])}
      />

      <header className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6">
        <span className="font-mono-code rounded-md border border-[#BDE3DD] bg-[#EAF6F4] px-2.5 py-1 text-[11px] font-bold text-[#175F58]">
          [PRIVACY-BY-DESIGN // LUẬT 91/2025/QH15]
        </span>
        <h1 className="font-display mt-3 text-2xl font-extrabold text-[#16213E] sm:text-3xl">
          Chính sách Bảo mật Dữ liệu Sinh viên
        </h1>
        <p className="mt-2 text-sm text-[#52607A]">
          LHU Mini Mart thiết kế bảo mật từ kiến trúc lõi để bảo vệ tối đa thông tin cá nhân của
          sinh viên và giảng viên Đại học Lạc Hồng.
        </p>
      </header>

      <div className="clay-surface space-y-4 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6 text-sm leading-relaxed text-[#52607A]">
        <h2 className="font-display text-lg font-extrabold text-[#16213E]">
          1. Nguyên tắc Ẩn danh trên Tem giấy &amp; Trạm Nhận hàng
        </h2>
        <p>
          Tem dán trên túi hàng chỉ hiển thị 4 thông tin vận hành tối thiểu:{" "}
          <strong className="text-[#16213E]">Cơ sở · Phòng/Trạm · Mã đơn #042 · Số kiện</strong>.
          Hệ thống tuyệt đối <strong className="text-[#D85A2A]">không in MSSV, họ tên đầy đủ hay
          số điện thoại</strong> lên tem giấy hoặc ảnh xác nhận giao dự phòng.
        </p>

        <h2 className="font-display pt-2 text-lg font-extrabold text-[#16213E]">
          2. Phạm vi Thu thập &amp; Lưu trữ
        </h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Thông tin đăng nhập Google và số điện thoại liên hệ chỉ dùng để xác thực đơn hàng, đối
            soát thanh toán VietQR và hỗ trợ xử lý sự cố giao nhận.
          </li>
          <li>
            Chúng tôi không bán, chia sẻ dữ liệu cá nhân cho bên thứ ba ngoài phạm vi thực hiện đơn
            hàng nội bộ.
          </li>
          <li>
            Người dùng có quyền yêu cầu xuất hoặc xóa dữ liệu tài khoản bất kỳ lúc nào qua trang{" "}
            <strong className="text-[#16213E]">Liên hệ</strong>.
          </li>
        </ul>
      </div>
    </article>
  );
}
