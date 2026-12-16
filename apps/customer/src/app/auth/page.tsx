import { Check, MapPin, ShieldCheck, Ticket } from "lucide-react";
import type { Metadata } from "next";
import { LoginPanel } from "@/features/auth/login-panel";

export const metadata: Metadata = {
  title: "Đăng nhập tài khoản LHU",
  robots: { index: false, follow: false },
};

export default function AuthPage() {
  return (
    <div className="mx-auto grid max-w-4xl grid-cols-1 gap-4 py-1 sm:py-4 lg:grid-cols-12 lg:items-stretch lg:gap-5">
      {/* Trên Mobile ưu tiên Form đăng nhập hiện NGAY màn hình đầu tiên; Desktop đặt bên phải */}
      <div className="order-1 lg:order-2 lg:col-span-7">
        <LoginPanel />
      </div>

      {/* Thẻ quyền lợi & phiếu nhận mẫu gọn gàng */}
      <aside className="order-2 flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#1C1E21] p-5 text-[#F8F9FA] sm:p-6 lg:order-1 lg:col-span-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-[#FF8A5B]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Thành viên ĐH Lạc Hồng
          </span>
          <h1 className="mt-3 text-lg font-extrabold leading-snug tracking-tight sm:text-2xl">
            Đặt đồ ăn &amp; đồ học tập trong 4 chạm.
          </h1>
          <ul className="mt-3.5 space-y-2 text-xs text-[#CFD1D4]">
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF5A1F]" aria-hidden="true" />
              <span>0% đội giá thực đơn quán đối tác quanh trường.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF5A1F]" aria-hidden="true" />
              <span>Nhận gọn tại trạm ngăn A–F, tuyệt đối không lộ MSSV.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF5A1F]" aria-hidden="true" />
              <span>Lưu đơn quen 1 chạm và mở khóa mã giảm giá sinh viên.</span>
            </li>
          </ul>
        </div>

        <div className="mt-5 rounded-xl border border-dashed border-[#3E4248] bg-[#26292E] p-3.5">
          <div className="flex items-center justify-between text-[11px] text-[#A5A9AE]">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Ticket className="h-3.5 w-3.5 text-[#FF5A1F]" aria-hidden="true" />
              PHIẾU NHẬN MẪU
            </span>
            <span className="inline-flex items-center gap-1 font-semibold">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              CS 3 · Ngăn B
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="tabular-nums text-2xl font-extrabold tracking-wider text-white sm:text-3xl">
              B482
            </span>
            <span className="rounded-full bg-[#FF5A1F]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#FF8A5B]">
              Đợt 11:30
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
