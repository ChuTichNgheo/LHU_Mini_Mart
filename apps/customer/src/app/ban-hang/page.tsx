import type { Metadata } from "next";
import { SellerStudioView } from "@/features/student-seller/seller-studio-view";

export const metadata: Metadata = {
  title: "Bán hàng Sinh viên LHU — Student Seller Studio",
  description:
    "Mở gian hàng khởi nghiệp sinh viên Đại học Lạc Hồng miễn phí: bán đồ handmade, đồ ăn nhà làm, gom order hoặc giáo trình cũ. Hỗ trợ giao Trạm Ngăn A–F 3k hoặc tự giao sân trường 0đ.",
  alternates: { canonical: "/ban-hang" },
};

export default function StudentSellerPage() {
  return <SellerStudioView />;
}
