import type { Metadata } from "next";
import { ContactPageContent } from "@/features/contact/contact-page-content";

export const metadata: Metadata = {
  title: "Liên hệ & Hỗ trợ 9 Cơ sở LHU",
  description:
    "Chat Zalo, Fanpage Facebook, gửi góp ý, đăng ký quán đối tác hoặc xem bản đồ 9 cơ sở Đại học Lạc Hồng được LHU Mini Mart hỗ trợ.",
  alternates: { canonical: "/lien-he" },
};

export default function LienHePage() {
  return <ContactPageContent />;
}
