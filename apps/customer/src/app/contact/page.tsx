import type { Metadata } from "next";
import { CampusMiniMap } from "@/features/campus-map/campus-mini-map";
import { ContactForm } from "@/features/contact/contact-form";

export const metadata: Metadata = {
  title: "Liên hệ & Bản đồ 9 Cơ sở LHU",
  description:
    "Gửi góp ý, đăng ký quán đối tác hoặc xem bản đồ 9 cơ sở Đại học Lạc Hồng được LHU Mini Mart hỗ trợ.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <ContactForm />
      <CampusMiniMap />
    </div>
  );
}
