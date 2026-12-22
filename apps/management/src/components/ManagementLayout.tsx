import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bell,
  Boxes,
  ClipboardList,
  FileText,
  Landmark,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Tag,
  X,
} from "lucide-react";
import { Toaster } from "sonner";
import { CommandPaletteModal } from "../features/dashboard/CommandPaletteModal";
import { useAdminOps } from "../lib/admin-ops-context";
import { IS_SANDBOX_ALLOWED, useAuth } from "../lib/auth-context";
import { useFeatureFlags } from "../lib/feature-flags-context";
import { SANDBOX_VENDOR_ORDERS } from "../lib/sandbox-data";
import { printThermalLabels } from "../lib/thermal-print";

export type AdminSection =
  | "orders"
  | "vendors"
  | "inventory"
  | "allocation"
  | "deliveries"
  | "finance"
  | "dev-console"
  | "campus-map"
  | "moderation"
  | "promotions"
  | "cms-seo";

interface ManagementLayoutProps {
  readonly activeAdminSection: AdminSection;
  readonly onSelectAdminSection: (section: AdminSection) => void;
  readonly children: ReactNode;
}

interface NavItemConfig {
  readonly id: AdminSection;
  readonly label: string;
  readonly icon: typeof ClipboardList;
  readonly visible: boolean;
}

function formatCampusChipLabel(shortCode: string): string {
  if (shortCode === "K") return "KTX";
  return `CS ${shortCode}`;
}

function formatTodayDdMmYyyy(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function ManagementLayout({
  activeAdminSection,
  onSelectAdminSection,
  children,
}: ManagementLayoutProps) {
  const { session, enterSandboxRole, logout } = useAuth();
  const { flags } = useFeatureFlags();
  const {
    campuses,
    toggleCampusQuickStatus,
    togglingCampusId,
    searchQuery,
    setSearchQuery,
    slaBreachCount,
    sseConnected,
  } = useAdminOps();

  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (session?.user.role !== "ADMIN") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [session?.user.role]);

  const navItems = useMemo<NavItemConfig[]>(() => {
    const items: NavItemConfig[] = [
      { id: "orders", label: "Đơn hàng", icon: ClipboardList, visible: true },
      { id: "vendors", label: "Quán đối tác", icon: Store, visible: true },
      { id: "inventory", label: "Kho LHU", icon: Boxes, visible: true },
      { id: "allocation", label: "Cơ sở & Trạm", icon: MapPin, visible: true },
      { id: "finance", label: "Đối soát", icon: Landmark, visible: true },
      { id: "dev-console", label: "Cấu hình", icon: Settings, visible: true },
      {
        id: "campus-map",
        label: "Bản đồ",
        icon: MapIcon,
        visible: flags.enable_admin_map_home,
      },
      {
        id: "moderation",
        label: "Kiểm duyệt",
        icon: ShieldCheck,
        visible: flags.enable_student_shop || flags.enable_reviews,
      },
      {
        id: "promotions",
        label: "Khuyến mãi",
        icon: Tag,
        visible: flags.enable_promotions,
      },
      {
        id: "cms-seo",
        label: "CMS & Blog",
        icon: FileText,
        visible: flags.enable_blog_cms,
      },
    ];
    return items.filter((item) => item.visible);
  }, [flags]);

  // Sắp xếp chip cơ sở ưu tiên cụm chính (CS 1, CS 2, CS 3, KTX, CS 4, CS 5...)
  const orderedCampusChips = useMemo(() => {
    const priorityOrder = ["1", "2", "3", "K", "4", "5", "6", "D", "T"];
    return [...campuses].sort((a, b) => {
      const ia = priorityOrder.indexOf(a.short_code);
      const ib = priorityOrder.indexOf(b.short_code);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [campuses]);

  if (!session) return null;

  // Quán đối tác & Shipper dùng shell Mobile-First chuyên biệt (Header #0A4396 + Bottom Nav 3 tab)
  if (session.user.role === "VENDOR" || session.user.role === "SHIPPER") {
    return (
      <div className="min-h-dvh bg-[#F5F7FA] text-[#111827]">
        <Toaster position="top-right" richColors />
        {children}
      </div>
    );
  }

  const todayLabel = formatTodayDdMmYyyy();
  const adminShortName = session.user.full_name || "Điều phối viên";

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0A4396] text-white">
      {/* Logo Header */}
      <div className="flex items-center justify-between gap-2.5 px-4 pt-5 pb-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/icon.svg"
            alt="LHU Mini Mart"
            width={40}
            height={40}
            className="h-10 w-10 shrink-0 rounded-xl shadow-xs ring-1 ring-white/25"
          />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[15px] font-bold tracking-tight text-white">
              LHU Quản lý
            </div>
            <div className="truncate text-[11px] font-medium text-white/75">
              Hệ thống vận hành
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Đóng thanh điều hướng"
          className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main Nav Items */}
      <nav
        aria-label="Điều hướng phân hệ Quản trị"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-2"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            activeAdminSection === item.id ||
            (item.id === "allocation" && activeAdminSection === "deliveries");
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectAdminSection(item.id);
                setMobileMenuOpen(false);
              }}
              aria-current={active ? "page" : undefined}
              className={`flex h-11 w-full items-center gap-3 rounded-xl px-3.5 text-[13.5px] transition ${
                active
                  ? "bg-white font-semibold text-[#0A4396] shadow-xs"
                  : "font-medium text-white/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] shrink-0 ${active ? "text-[#0A4396]" : "text-white/80"}`}
                strokeWidth={active ? 2.2 : 1.9}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bộ chuyển vai trò xem nhanh — ẩn hoàn toàn trên tài khoản thật / production */}
      {IS_SANDBOX_ALLOWED && session.isSandboxMode && (
        <div className="mx-3 mb-3 rounded-xl border border-white/15 bg-white/8 p-2">
          <div className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-white/65">
            Chuyển góc nhìn nhanh
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(["ADMIN", "VENDOR", "SHIPPER"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => enterSandboxRole(r)}
                className={`h-7 rounded-lg text-[11px] font-semibold transition ${
                  session.user.role === r
                    ? "bg-white text-[#0A4396]"
                    : "text-white/80 hover:bg-white/15 hover:text-white"
                }`}
              >
                {r === "ADMIN" ? "Admin" : r === "VENDOR" ? "Quán" : "Shipper"}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Admin Identity */}
      <div className="border-t border-white/15 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 leading-tight">
            <div className="truncate text-xs font-semibold text-white">
              Admin · {adminShortName}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-white/70">CS 3 · Trạm chính</div>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            title="Đăng xuất"
            aria-label="Đăng xuất"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-[#F5F7FA] text-[#111827]">
      <Toaster position="top-right" richColors />

      {/* Desktop Fixed Left Sidebar (224px, solid #0A4396) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[224px] shrink-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-over Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[#111827]/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="h-full w-[240px] shrink-0 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[224px]">
        {/* White Top Bar (h-16) */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 lg:px-6">
          {/* Left: Mobile Menu + Active Batch & Online Status */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#111827] hover:bg-[#F5F7FA] lg:hidden"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>

            <div className="shrink-0 leading-tight">
              <div className="text-[15px] font-bold tracking-tight text-[#111827]">
                Đợt Trưa · 12:00
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#16A34A]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    sseConnected || (IS_SANDBOX_ALLOWED && session.isSandboxMode)
                      ? "bg-[#16A34A]"
                      : "bg-[#D97706]"
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {sseConnected || (IS_SANDBOX_ALLOWED && session.isSandboxMode)
                    ? "Trực tuyến"
                    : "Đang đồng bộ"}
                </span>
              </div>
            </div>

            {/* Center-Left: Campus Quick-Toggle Chips */}
            <div
              className="no-scrollbar hidden items-center gap-1.5 overflow-x-auto pl-3 xl:flex"
              aria-label="Bật tắt nhanh cơ sở LHU"
            >
              {orderedCampusChips.slice(0, 6).map((campus) => {
                const isActive = campus.status === "ACTIVE";
                const busy = togglingCampusId === campus.id;
                return (
                  <button
                    key={campus.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleCampusQuickStatus(campus)}
                    title={`${campus.name} — ${isActive ? "Đang mở (bấm để khóa)" : "Tạm khóa (bấm để mở)"}`}
                    className={`h-8 shrink-0 rounded-lg border px-2.5 text-xs transition disabled:opacity-50 ${
                      isActive
                        ? "border-[#0A4396] bg-[#EBF3FF] font-semibold text-[#0A4396] hover:bg-[#DCEBFF]"
                        : "border-[#E2E8F0] bg-white font-medium text-[#64748B] hover:border-[#94A3B8] hover:text-[#111827]"
                    }`}
                  >
                    {formatCampusChipLabel(campus.short_code)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Search Input + Notification Bell + Current Date */}
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <div className="relative hidden w-56 sm:block md:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && activeAdminSection !== "orders") {
                    onSelectAdminSection("orders");
                  }
                }}
                placeholder="Tìm mã đơn, quán, trạm..."
                aria-label="Tìm mã đơn, quán, trạm"
                className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pr-3 pl-9 text-xs font-medium text-[#111827] placeholder:text-[#94A3B8] transition focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (activeAdminSection !== "orders") {
                  onSelectAdminSection("orders");
                } else {
                  setCmdOpen(true);
                }
              }}
              aria-label="Thông báo vận hành và lệnh nhanh"
              title="Lệnh nhanh (Ctrl+K)"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#64748B] transition hover:border-[#E2E8F0] hover:bg-[#F8FAFC] hover:text-[#111827]"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
              {slaBreachCount > 0 && (
                <span
                  className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#DC2626]"
                  aria-label={`${slaBreachCount} cảnh báo quá 5 phút`}
                />
              )}
            </button>

            <span className="hidden font-mono text-xs font-medium text-[#64748B] tabular-nums md:inline">
              {todayLabel}
            </span>
          </div>
        </header>

        {/* Main Content Canvas (#F5F7FA) */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">{children}</main>
      </div>

      <CommandPaletteModal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onSelectSection={onSelectAdminSection}
        onQuickPrintAll={() => {
          if (IS_SANDBOX_ALLOWED && session.isSandboxMode) {
            const allLabels = SANDBOX_VENDOR_ORDERS.flatMap((o) => o.paper_labels);
            printThermalLabels(allLabels, "LHU PRINT QUEUE");
            return;
          }
          onSelectAdminSection("orders");
        }}
      />
    </div>
  );
}
