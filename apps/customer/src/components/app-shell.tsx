"use client";

import {
  BookOpenText,
  CaretDown,
  ChatCircleDots,
  House,
  MapPin,
  MapPinArea,
  Receipt,
  Storefront,
  UserCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/features/auth/auth-context";
import {
  formatCampusShortLabel,
  useCampusPicker,
} from "@/features/campus-map/campus-picker-context";
import { useCart } from "@/features/cart/cart-context";

const NAV_ITEMS = [
  { href: "/", label: "Trang chủ", icon: House },
  { href: "/orders", label: "Đơn hàng", icon: Receipt },
  { href: "/ban-hang", label: "Bán hàng SV", icon: Storefront },
  { href: "/blog", label: "Cẩm nang", icon: BookOpenText },
] as const;

export function openAiAssistant() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("lhu:open-ai"));
  }
}

export function openCommandSearch() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("lhu:open-search"));
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { totals } = useCart();
  const { selectedCampus, openPicker } = useCampusPicker();
  const zaloUrl = process.env.NEXT_PUBLIC_ZALO_URL ?? "https://zalo.me";
  const fbUrl = process.env.NEXT_PUBLIC_FB_URL ?? "https://m.me";

  const shortUserName = user ? user.full_name.trim().split(/\s+/).slice(-1)[0] : null;
  const userInitial = shortUserName ? shortUserName.charAt(0).toUpperCase() : null;
  const hasCartItems = totals.itemsCount > 0;
  const campusLabel = formatCampusShortLabel(selectedCampus);

  return (
    <div className="bg-blueprint-grid flex min-h-dvh flex-col text-[#16213E]">
      {/* Header nổi kem ấm: Mobile gộp Trạm nhận hàng + Avatar gọn; Desktop giữ Logo + Nav */}
      <header className="sticky top-0 z-30 border-b border-[#E6DFD3] bg-[#F5F1E9]/94 backdrop-blur-md">
        <div className="mx-auto flex h-[52px] max-w-6xl items-center justify-between gap-2 px-3.5 sm:px-4 md:h-[60px]">
          {/* Mobile Header Left: Nút chọn Trạm nhận hàng (chuẩn GrabFood/ShopeeFood) */}
          <button
            type="button"
            onClick={openPicker}
            aria-label="Chọn trạm nhận hàng Đại học Lạc Hồng"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-xl py-1 text-left transition active:opacity-80 md:hidden"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFF1EB] text-[#D85A2A] shadow-2xs ring-1 ring-[#F8CDBB]/70">
              <MapPin size={17} weight="fill" aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#52607A]">
                Giao đến
              </span>
              <span className="flex items-center gap-1 text-[13.5px] font-extrabold text-[#16213E]">
                <span className="truncate">{campusLabel}</span>
                <CaretDown size={13} weight="bold" className="shrink-0 text-[#D85A2A]" />
              </span>
            </span>
          </button>

          {/* Desktop Header Left: Logo LHU Mini Mart */}
          <Link href="/" className="group hidden min-w-0 items-center gap-2.5 md:flex">
            <span className="clay-icon-badge relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#16213E] text-[#FAF9F5] transition-transform group-hover:scale-[1.04]">
              <Storefront size={19} weight="duotone" aria-hidden="true" />
              <span
                className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#FAF9F5] bg-[#D85A2A]"
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0 leading-tight">
              <span className="font-display block truncate text-[15px] font-extrabold tracking-tight text-[#16213E]">
                LHU Mini Mart
              </span>
              <span className="block truncate text-[11px] font-medium text-[#52607A]">
                9 cơ sở LHU · Giá gốc 0% đội giá
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`touch-target inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-semibold transition ${
                    isActive
                      ? "bg-[#16213E] text-[#FAF9F5] shadow-2xs"
                      : "text-[#52607A] hover:bg-[#EFEAE0] hover:text-[#16213E]"
                  }`}
                >
                  <Icon
                    size={16}
                    weight={isActive ? "fill" : "duotone"}
                    aria-hidden="true"
                  />
                  {item.label}
                </Link>
              );
            })}

            <div className="mx-1.5 h-5 w-px bg-[#E6DFD3]" aria-hidden="true" />

            <Link
              href="/auth"
              className={`touch-target inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px] font-semibold transition ${
                pathname?.startsWith("/auth")
                  ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5]"
                  : "border-[#D6CCBC] bg-white text-[#16213E] hover:border-[#16213E]"
              }`}
            >
              <UserCircle
                size={17}
                weight="duotone"
                className={pathname?.startsWith("/auth") ? "text-[#F8B08E]" : "text-[#D85A2A]"}
                aria-hidden="true"
              />
              {shortUserName ?? "Đăng nhập"}
            </Link>
          </nav>

          {/* Mobile Compact Action: Icon Avatar tròn gọn góc phải */}
          <div className="flex shrink-0 items-center md:hidden">
            <Link
              href="/auth"
              aria-label={shortUserName ? `Tài khoản ${shortUserName}` : "Đăng nhập"}
              title={shortUserName ?? "Đăng nhập"}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
                pathname?.startsWith("/auth")
                  ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5]"
                  : userInitial
                    ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5]"
                    : "border-[#E6DFD3] bg-white text-[#D85A2A] shadow-2xs"
              }`}
            >
              {userInitial ? (
                <span className="font-display text-xs font-extrabold">{userInitial}</span>
              ) : (
                <UserCircle size={20} weight="duotone" aria-hidden="true" />
              )}
            </Link>
          </div>
        </div>
      </header>

      <main
        className={`mx-auto w-full max-w-6xl flex-1 px-3.5 pt-2.5 sm:px-4 sm:pt-4 md:pb-14 ${
          hasCartItems ? "pb-44" : "pb-24"
        }`}
      >
        {children}
      </main>

      {/* Footer kem trắng ấm nổi trên nền kem dịu */}
      <footer
        className={`border-t border-[#E6DFD3] bg-[#FAF9F5] md:pb-7 ${
          hasCartItems ? "pb-36" : "pb-20"
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-3.5 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-sm font-extrabold tracking-tight text-[#16213E]">
              LHU Mini Mart
            </p>
            <p className="mt-0.5 text-xs text-[#52607A]">
              Giao theo đợt tới 9 cơ sở ĐH Lạc Hồng · Giá gốc tại quán 0% đội giá.
            </p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-[#52607A]">
              <Link href="/gioi-thieu" className="hover:text-[#16213E] hover:underline">
                Giới thiệu
              </Link>
              <Link href="/huong-dan-mua-hang" className="hover:text-[#16213E] hover:underline">
                Hướng dẫn 4 chạm
              </Link>
              <Link href="/chinh-sach-giao-hang" className="hover:text-[#16213E] hover:underline">
                Chính sách giao hàng
              </Link>
              <Link href="/chinh-sach-bao-mat" className="hover:text-[#16213E] hover:underline">
                Bảo mật Privacy-by-Design
              </Link>
              <Link href="/co-so/3" className="hover:text-[#16213E] hover:underline">
                9 Cơ sở LHU
              </Link>
              <Link href="/ban-hang" className="font-bold text-[#D85A2A] hover:underline">
                Mở Shop Sinh viên
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <a
              href={zaloUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-target inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-white px-3.5 py-2 text-xs font-bold text-[#16213E] transition hover:border-[#16213E] sm:rounded-full"
            >
              <ChatCircleDots size={15} weight="duotone" className="text-[#1F7A72]" aria-hidden="true" />
              Hỗ trợ Zalo
            </a>
            <a
              href={fbUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-target inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-white px-3.5 py-2 text-xs font-bold text-[#16213E] transition hover:border-[#16213E] sm:rounded-full"
            >
              <ChatCircleDots size={15} weight="duotone" className="text-[#1D4ED8]" aria-hidden="true" />
              Facebook
            </a>
            <Link
              href="/contact"
              className="touch-target col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16213E] px-4 py-2 text-xs font-bold text-[#FAF9F5] transition hover:bg-[#0E172E] sm:col-span-1 sm:rounded-full"
            >
              <MapPinArea size={15} weight="duotone" className="text-[#F8B08E]" aria-hidden="true" />
              Bản đồ 9 cơ sở &amp; Liên hệ
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Thanh điều hướng nhanh"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E6DFD3] bg-[#FAF9F5]/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-4 px-1 pb-1 pt-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`touch-target flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition ${
                  isActive ? "text-[#D85A2A]" : "text-[#52607A]"
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                    isActive ? "bg-[#FFF1EB]" : "bg-transparent"
                  }`}
                >
                  <Icon
                    size={19}
                    weight={isActive ? "fill" : "duotone"}
                    className={isActive ? "text-[#D85A2A]" : "text-[#52607A]"}
                    aria-hidden="true"
                  />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
