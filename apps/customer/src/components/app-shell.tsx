"use client";

import {
  Bell,
  BookOpen,
  ChevronDown,
  ClipboardList,
  MapPin,
  MessageCircle,
  Search,
  ShoppingCart,
  Store,
  User,
  UtensilsCrossed,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { useAuth } from "@/features/auth/auth-context";
import {
  formatCampusShortLabel,
  LockedCampusBanner,
  useCampusPicker,
} from "@/features/campus-map/campus-picker-context";
import { useCart } from "@/features/cart/cart-context";
import { CartDrawer } from "@/features/cart/cart-drawer";
import { useFeatureFlags } from "@/features/config/feature-flags-context";
import { FB_CONTACT_URL, ZALO_CONTACT_URL } from "@/features/contact/contact-links";
import { triggerHaptic } from "@/lib/haptics";

export function openAiAssistant() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("lhu:open-ai"));
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { totals, cartOpen, setCartOpen, openCart, searchQuery, setSearchQuery } = useCart();
  const { selectedCampus, openPicker } = useCampusPicker();
  const { flags } = useFeatureFlags();

  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const isHome = pathname === "/";
  const isBlog = Boolean(pathname?.startsWith("/blog"));
  const isStudentShop = Boolean(pathname?.startsWith("/ban-hang"));
  const isContact = Boolean(pathname?.startsWith("/lien-he") || pathname?.startsWith("/contact"));
  const isOrders = Boolean(pathname?.startsWith("/orders"));
  const isAuth = Boolean(pathname?.startsWith("/auth"));
  const isSecondaryCanvas = !isHome;

  const shortUserName = user ? user.full_name.trim().split(/\s+/).slice(-1)[0] : null;
  const userInitial = shortUserName ? shortUserName.charAt(0).toUpperCase() : null;
  const hasCartItems = totals.itemsCount > 0;
  const campusLabel = selectedCampus
    ? `${formatCampusShortLabel(selectedCampus)}${
        selectedCampus.status !== "ACTIVE" ? " (Tạm khóa)" : ""
      }`
    : formatCampusShortLabel(selectedCampus);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isHome) {
      router.push("/");
    }
    setMobileSearchOpen(false);
  }

  return (
    <div
      className={`flex min-h-dvh flex-col text-[#111827] ${
        isSecondaryCanvas ? "bg-[#F5F7FA]" : "bg-white"
      }`}
    >
      {/* Top Header: Clean White — Mobile & Desktop match reference mockups */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white">
        {/* Mobile Header (< 1024px) */}
        <div className="flex h-14 items-center justify-between gap-2.5 px-3.5 lg:hidden">
          <button
            type="button"
            onClick={openPicker}
            aria-label="Chọn cơ sở Đại học Lạc Hồng nhận hàng"
            className="inline-flex h-10 max-w-[calc(100%-52px)] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 text-[13.5px] font-medium text-[#111827] transition hover:border-[#0A4396] active:scale-[0.98]"
          >
            <MapPin className="h-4 w-4 shrink-0 text-[#111827]" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">{campusLabel}</span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-[#64748B]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setMobileSearchOpen((prev) => !prev);
            }}
            aria-label={mobileSearchOpen ? "Đóng tìm kiếm" : "Tìm kiếm sản phẩm"}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
              mobileSearchOpen || searchQuery
                ? "border-[#0A4396] bg-[#EBF3FF] text-[#0A4396]"
                : "border-[#E5E7EB] bg-white text-[#111827]"
            }`}
          >
            {mobileSearchOpen ? (
              <X className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Search className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Mobile Lightweight Search Bar (no cmdk modal) */}
        {mobileSearchOpen && (
          <form
            onSubmit={handleSearchSubmit}
            className="border-t border-[#E5E7EB] bg-white px-3.5 py-2.5 lg:hidden"
          >
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#64748B]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm cơm trưa, nước uống, đồ học tập..."
                aria-label="Tìm kiếm món ăn và sản phẩm"
                className="h-10 w-full rounded-full border border-[#E5E7EB] bg-[#F5F7FA] pl-10 pr-9 text-sm text-[#111827] placeholder:text-[#64748B] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa từ khóa"
                  className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-full text-[#64748B] hover:text-[#111827]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              )}
            </div>
          </form>
        )}

        {/* Desktop Header (>= 1024px) */}
        <div className="mx-auto hidden h-16 max-w-7xl items-center justify-between gap-4 px-6 lg:flex">
          <div className="flex items-center gap-4">
            {/* Brand Logo */}
            <Link
              href="/"
              onClick={() => setSearchQuery("")}
              className="group flex shrink-0 items-center gap-2.5"
            >
              <img
                src="/icon.svg"
                alt="LHU Mini Mart"
                width={36}
                height={36}
                className="h-9 w-9 shrink-0 rounded-xl shadow-xs transition group-hover:scale-[1.03]"
              />
              <span className="leading-tight">
                <span className="block text-[18px] font-bold tracking-tight text-[#0A4396]">
                  LHU Mini Mart
                </span>
                <span className="block text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  SIÊU THỊ &amp; ĐỒ ĂN SINH VIÊN
                </span>
              </span>
            </Link>

            {/* Campus Selector Pill */}
            <button
              type="button"
              onClick={openPicker}
              aria-label="Chọn cơ sở nhận hàng"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 text-[13px] font-medium text-[#111827] transition hover:border-[#0A4396]"
            >
              <MapPin className="h-4 w-4 text-[#111827]" strokeWidth={1.75} aria-hidden="true" />
              <span className="max-w-[190px] truncate">{campusLabel}</span>
              <ChevronDown className="h-4 w-4 text-[#64748B]" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {/* Centered Rounded Search Bar */}
          <form onSubmit={handleSearchSubmit} className="relative mx-2 flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm cơm trưa, nước uống, đồ học tập..."
              aria-label="Tìm cơm trưa, nước uống, đồ học tập"
              className="h-10 w-full rounded-full border border-[#E5E7EB] bg-white pl-10 pr-9 text-[13px] text-[#111827] placeholder:text-[#64748B] transition focus:border-[#0A4396] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#111827]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            )}
          </form>

          {/* Right Action Cluster */}
          <div className="flex shrink-0 items-center gap-2.5">
            {flags.enable_student_shop && (
              <Link
                href="/ban-hang"
                className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${
                  isStudentShop
                    ? "bg-[#EBF3FF] font-semibold text-[#0A4396]"
                    : "text-[#64748B] hover:text-[#0A4396]"
                }`}
              >
                Shop Sinh viên
              </Link>
            )}
            {flags.enable_blog_cms && (
              <Link
                href="/blog"
                className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${
                  isBlog
                    ? "bg-[#EBF3FF] font-semibold text-[#0A4396]"
                    : "text-[#64748B] hover:text-[#0A4396]"
                }`}
              >
                Cẩm nang
              </Link>
            )}

            <Link
              href="/lien-he"
              className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${
                isContact
                  ? "bg-[#EBF3FF] font-semibold text-[#0A4396]"
                  : "text-[#64748B] hover:text-[#0A4396]"
              }`}
            >
              Liên hệ
            </Link>

            <Link
              href="/orders"
              aria-label="Đơn hàng và thông báo"
              title="Đơn hàng của bạn"
              className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                isOrders
                  ? "bg-[#EBF3FF] text-[#0A4396]"
                  : "text-[#111827] hover:bg-[#F5F7FA]"
              }`}
            >
              <Bell className="h-[19px] w-[19px]" strokeWidth={1.75} aria-hidden="true" />
            </Link>

            <Link
              href="/auth"
              aria-label={shortUserName ? `Tài khoản ${shortUserName}` : "Đăng nhập"}
              title={shortUserName ?? "Tài khoản"}
              className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                isAuth || userInitial
                  ? "border-[#0A4396] bg-[#EBF3FF] text-[#0A4396]"
                  : "border-[#E5E7EB] bg-[#F5F7FA] text-[#111827] hover:border-[#0A4396]"
              }`}
            >
              {userInitial ? (
                <span className="text-xs font-bold">{userInitial}</span>
              ) : (
                <User className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              )}
            </Link>

            <button
              type="button"
              onClick={() => {
                triggerHaptic("tap");
                openCart();
              }}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#0A4396] px-4 text-[13px] font-semibold text-white transition hover:bg-[#08357A] active:scale-[0.98]"
            >
              <ShoppingCart className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              <span className="tabular-nums">Giỏ hàng ({totals.itemsCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Banner cảnh báo khi cơ sở khách đang chọn vừa bị Admin khóa */}
      <LockedCampusBanner />

      {/* Main Content */}
      <main
        className={`w-full flex-1 ${
          isHome
            ? hasCartItems
              ? "pb-36 lg:pb-10"
              : "pb-20 lg:pb-10"
            : `mx-auto max-w-5xl px-4 py-5 ${hasCartItems ? "pb-32" : "pb-24"} lg:pb-14`
        }`}
      >
        {children}
      </main>

      {/* Subtle Minimal Footer (Desktop & Secondary Pages) */}
      <footer className="hidden border-t border-[#E5E7EB] bg-white lg:block">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-[#64748B]">
          <div className="flex items-center gap-2">
            <img
              src="/icon.svg"
              alt=""
              width={20}
              height={20}
              aria-hidden="true"
              className="h-5 w-5 shrink-0 rounded-md"
            />
            <span className="font-bold text-[#0A4396]">LHU Mini Mart</span>
            <span>·</span>
            <span>Siêu thị &amp; Đồ ăn Sinh viên ĐH Lạc Hồng · Giá gốc 0% đội giá</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-medium">
            <Link href="/gioi-thieu" className="hover:text-[#0A4396]">
              Giới thiệu
            </Link>
            <Link href="/huong-dan-mua-hang" className="hover:text-[#0A4396]">
              Hướng dẫn đặt hàng
            </Link>
            <Link href="/chinh-sach-giao-hang" className="hover:text-[#0A4396]">
              Chính sách giao hàng
            </Link>
            <Link href="/chinh-sach-bao-mat" className="hover:text-[#0A4396]">
              Bảo mật
            </Link>
            <Link href="/co-so/3" className="hover:text-[#0A4396]">
              9 Cơ sở LHU
            </Link>
            <Link href="/lien-he" className="hover:text-[#0A4396]">
              Liên hệ
            </Link>
            {flags.enable_student_shop && (
              <Link href="/ban-hang" className="font-semibold text-[#0A4396] hover:underline">
                Shop Sinh viên
              </Link>
            )}
            {flags.enable_blog_cms && (
              <Link href="/blog" className="hover:text-[#0A4396]">
                Cẩm nang
              </Link>
            )}
            <a
              href={ZALO_CONTACT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#0068FF] hover:underline"
            >
              Zalo
            </a>
            <a
              href={FB_CONTACT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#1877F2] hover:underline"
            >
              Facebook
            </a>
          </div>
        </div>
      </footer>

      {/* Global Cart Drawer accessible from Desktop header & Floating Cart Bar */}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />

      {/* Mobile Bottom Navigation (4 tabs, hoặc 5 tab khi bật Shop Sinh viên) */}
      <nav
        aria-label="Thanh điều hướng nhanh"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white lg:hidden"
      >
        <div
          className={`grid h-16 px-1 ${
            flags.enable_student_shop ? "grid-cols-5" : "grid-cols-4"
          }`}
        >
          <Link
            href="/"
            onClick={() => setSearchQuery("")}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] transition ${
              isHome ? "font-semibold text-[#0A4396]" : "font-medium text-[#64748B]"
            }`}
          >
            <UtensilsCrossed
              className="h-5 w-5"
              strokeWidth={isHome ? 2.1 : 1.75}
              aria-hidden="true"
            />
            <span>Đặt món</span>
          </Link>

          {flags.enable_student_shop && (
            <Link
              href="/ban-hang"
              className={`flex flex-col items-center justify-center gap-1 text-[11px] transition ${
                isStudentShop ? "font-semibold text-[#0A4396]" : "font-medium text-[#64748B]"
              }`}
            >
              <Store
                className="h-5 w-5"
                strokeWidth={isStudentShop ? 2.1 : 1.75}
                aria-hidden="true"
              />
              <span>Shop SV</span>
            </Link>
          )}

          {flags.enable_blog_cms ? (
            <Link
              href="/blog"
              className={`flex flex-col items-center justify-center gap-1 text-[11px] transition ${
                isBlog ? "font-semibold text-[#0A4396]" : "font-medium text-[#64748B]"
              }`}
            >
              <BookOpen
                className="h-5 w-5"
                strokeWidth={isBlog ? 2.1 : 1.75}
                aria-hidden="true"
              />
              <span>Cẩm nang</span>
            </Link>
          ) : (
            <Link
              href="/lien-he"
              className={`flex flex-col items-center justify-center gap-1 text-[11px] transition ${
                isContact ? "font-semibold text-[#0A4396]" : "font-medium text-[#64748B]"
              }`}
            >
              <MessageCircle
                className="h-5 w-5"
                strokeWidth={isContact ? 2.1 : 1.75}
                aria-hidden="true"
              />
              <span>Liên hệ</span>
            </Link>
          )}

          <Link
            href="/orders"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] transition ${
              isOrders ? "font-semibold text-[#0A4396]" : "font-medium text-[#64748B]"
            }`}
          >
            <ClipboardList
              className="h-5 w-5"
              strokeWidth={isOrders ? 2.1 : 1.75}
              aria-hidden="true"
            />
            <span>Đơn hàng</span>
          </Link>

          <Link
            href="/auth"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] transition ${
              isAuth ? "font-semibold text-[#0A4396]" : "font-medium text-[#64748B]"
            }`}
          >
            <User className="h-5 w-5" strokeWidth={isAuth ? 2.1 : 1.75} aria-hidden="true" />
            <span>Tài khoản</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
