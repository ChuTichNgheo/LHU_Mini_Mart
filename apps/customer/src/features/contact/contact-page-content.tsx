import { Clock, ExternalLink, MapPin, MessageCircle, Phone, ThumbsUp } from "lucide-react";
import { CampusMiniMap } from "@/features/campus-map/campus-mini-map";
import { ContactForm } from "@/features/contact/contact-form";
import {
  FB_CONTACT_URL,
  ZALO_CONTACT_URL,
  ZALO_DISPLAY_PHONE,
} from "@/features/contact/contact-links";

export function ContactPageContent() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Top Quick Contact Bar */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
        <div className="bg-[#0A4396] px-5 py-5 text-white sm:px-6">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Liên hệ &amp; Hỗ trợ LHU Mini Mart
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-white/85 sm:text-sm">
            Cần hỗ trợ đơn hàng, đổi cơ sở nhận tại Trạm Ngăn A–F hoặc đăng ký quán đối tác quanh
            ĐH Lạc Hồng? Kết nối trực tiếp ngay bên dưới.
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/90">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Phone className="h-3.5 w-3.5 text-[#FFD600]" aria-hidden="true" />
              Hotline / Zalo: <strong className="text-white">{ZALO_DISPLAY_PHONE}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Clock className="h-3.5 w-3.5 text-[#FFD600]" aria-hidden="true" />
              06:30 – 21:00 hằng ngày
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <MapPin className="h-3.5 w-3.5 text-[#FFD600]" aria-hidden="true" />
              9 Cơ sở ĐH Lạc Hồng · Biên Hòa
            </span>
          </div>
        </div>

        {/* 2 Quick Contact Cards: Zalo + Facebook */}
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5">
          <a
            href={ZALO_CONTACT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[#0068FF]/25 bg-[#0068FF]/5 p-4 transition hover:border-[#0068FF] hover:bg-[#0068FF]/10"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0068FF] text-white shadow-2xs">
                <MessageCircle className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#111827] group-hover:text-[#0068FF]">
                  Chat Zalo LHU Mini Mart
                </p>
                <p className="text-xs text-[#64748B]">Phản hồi nhanh · {ZALO_DISPLAY_PHONE}</p>
              </div>
            </div>
            <ExternalLink
              className="h-4 w-4 shrink-0 text-[#0068FF] transition group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>

          <a
            href={FB_CONTACT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[#1877F2]/25 bg-[#1877F2]/5 p-4 transition hover:border-[#1877F2] hover:bg-[#1877F2]/10"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1877F2] text-white shadow-2xs">
                <ThumbsUp className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#111827] group-hover:text-[#1877F2]">
                  Fanpage Facebook LHU Mini Mart
                </p>
                <p className="text-xs text-[#64748B]">Cập nhật ưu đãi &amp; thực đơn ngày</p>
              </div>
            </div>
            <ExternalLink
              className="h-4 w-4 shrink-0 text-[#1877F2] transition group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
        </div>
      </section>

      <ContactForm />
      <CampusMiniMap />
    </div>
  );
}
