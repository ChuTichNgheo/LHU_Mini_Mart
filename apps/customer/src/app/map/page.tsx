import type { Metadata } from "next";
import { CampusMiniMap } from "@/features/campus-map/campus-mini-map";

export const metadata: Metadata = {
  title: "Bản đồ 9 Cơ sở LHU",
  description: "Xem nhanh cơ sở đang mở nhận hàng (Vùng A & Vùng B) và các điểm tạm khóa tại ĐH Lạc Hồng.",
  alternates: { canonical: "/map" },
};

export default function MapPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <CampusMiniMap />
    </div>
  );
}
