"use client";

import { MessageCircle } from "lucide-react";
import { FB_CONTACT_URL, ZALO_CONTACT_URL } from "@/features/contact/contact-links";

export function FloatingSocialButtons() {
  const zaloUrl = ZALO_CONTACT_URL;
  const fbUrl = FB_CONTACT_URL;

  return (
    <div className="fixed bottom-20 left-3 z-20 flex flex-col gap-2 md:bottom-6 md:left-5">
      <a
        href={zaloUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Nhắn tin Zalo LHU Mini Mart"
        className="touch-target inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-sky-600 px-3 py-2 text-xs font-extrabold text-white shadow-md hover:bg-sky-700"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        Zalo
      </a>
      <a
        href={fbUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Nhắn tin Facebook Messenger LHU Mini Mart"
        className="touch-target inline-flex items-center gap-1.5 rounded-full border border-blue-300 bg-blue-700 px-3 py-2 text-xs font-extrabold text-white shadow-md hover:bg-blue-800"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        FB
      </a>
    </div>
  );
}
