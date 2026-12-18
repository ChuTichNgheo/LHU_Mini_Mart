import { useEffect, useState, type ReactNode } from "react";
import {
  Bike,
  Boxes,
  Command,
  Landmark,
  LogOut,
  Map,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  Tag,
  Terminal,
  Truck,
} from "lucide-react";
import { Toaster } from "sonner";
import { CommandPaletteModal } from "../features/dashboard/CommandPaletteModal";
import { useAuth, type ManagementRole } from "../lib/auth-context";
import { SANDBOX_VENDOR_ORDERS } from "../lib/sandbox-data";
import { printThermalLabels } from "../lib/thermal-print";

export type AdminSection =
  | "map-dashboard"
  | "moderation"
  | "cms-seo"
  | "allocation"
  | "deliveries"
  | "inventory"
  | "vendors"
  | "promotions"
  | "finance"
  | "dev-console";

interface ManagementLayoutProps {
  readonly activeAdminSection: AdminSection;
  readonly onSelectAdminSection: (section: AdminSection) => void;
  readonly children: ReactNode;
}

const ADMIN_NAV_ITEMS: ReadonlyArray<{
  id: AdminSection;
  label: string;
  icon: typeof Map;
}> = [
  { id: "map-dashboard", label: "Bản đồ LHU", icon: Map },
  { id: "moderation", label: "Duyệt Shop SV", icon: ShieldCheck },
  { id: "cms-seo", label: "CMS & Blog SEO", icon: Sparkles },
  { id: "allocation", label: "Phân bổ động", icon: SlidersHorizontal },
  { id: "deliveries", label: "Điều phối giao", icon: Truck },
  { id: "inventory", label: "Kho SKU & Suất", icon: Boxes },
  { id: "vendors", label: "Quán & ATTP", icon: Store },
  { id: "promotions", label: "Mã giảm giá", icon: Tag },
  { id: "finance", label: "Đối soát 95/5", icon: Landmark },
  { id: "dev-console", label: "Dev Console", icon: Terminal },
];

const ROLE_BADGE: Record<ManagementRole, { label: string; style: string; icon: typeof Store }> = {
  VENDOR: {
    label: "QUÁN",
    style: "bg-[#FFF1EB] text-[#B84217] border-[#F5C6B3]",
    icon: Store,
  },
  SHIPPER: {
    label: "SHIPPER",
    style: "bg-[#EAF6F4] text-[#175F58] border-[#BDE3DD]",
    icon: Bike,
  },
  ADMIN: {
    label: "ADMIN",
    style: "bg-[#16213E] text-[#FAF9F5] border-[#16213E]",
    icon: Map,
  },
};

export function ManagementLayout({
  activeAdminSection,
  onSelectAdminSection,
  children,
}: ManagementLayoutProps) {
  const { session, enterSandboxRole, logout } = useAuth();
  const [cmdOpen, setCmdOpen] = useState(false);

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

  if (!session) return null;

  // Quán đối tác dùng giao diện Merchant KDS chuyên biệt (Top Bar & Bottom Nav riêng, sạch sẽ)
  if (session.user.role === "VENDOR") {
    return (
      <div className="min-h-dvh bg-[#F5F1E9] text-[#16213E]">
        <Toaster position="top-right" richColors />
        {children}
      </div>
    );
  }

  const badge = ROLE_BADGE[session.user.role];
  const BadgeIcon = badge.icon;

  return (
    <div className="min-h-dvh bg-[#F5F1E9] text-[#16213E]">
      <Toaster position="top-right" richColors />

      <header className="sticky top-0 z-30 border-b border-[#E6DFD3] bg-[#F5F1E9]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border sm:w-auto sm:gap-1.5 sm:rounded-full sm:px-3 sm:text-[11px] sm:font-extrabold sm:tracking-wide ${badge.style}`}
            >
              <BadgeIcon className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{badge.label}</span>
            </span>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-extrabold text-[#16213E]">
                {session.user.full_name}
              </div>
              <div className="truncate text-[11px] font-medium text-[#52607A]">
                {session.isSandboxMode ? "Sandbox · Dữ liệu thử nghiệm" : "Kết nối API & SSE trực tiếp"}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {session.user.role === "ADMIN" && (
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-white px-3 text-xs font-bold text-[#52607A] transition hover:border-[#16213E] hover:text-[#16213E]"
              >
                <Command className="h-3.5 w-3.5 text-[#D85A2A]" aria-hidden="true" />
                <span className="hidden sm:inline">Lệnh nhanh</span>
                <kbd className="rounded bg-[#F5F1E9] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#16213E]">
                  Ctrl+K
                </kbd>
              </button>
            )}

            {/* Bộ chuyển vai trò trên Desktop */}
            {session.isSandboxMode && (
              <div
                className="hidden items-center gap-1 rounded-full border border-[#E6DFD3] bg-white p-1 md:flex"
                aria-label="Chuyển nhanh vai trò Sandbox"
              >
                {(["VENDOR", "SHIPPER", "ADMIN"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => enterSandboxRole(r)}
                    className={`h-8 rounded-full px-3.5 text-xs font-bold transition ${
                      session.user.role === r
                        ? "bg-[#16213E] text-[#FAF9F5]"
                        : "text-[#52607A] hover:text-[#16213E]"
                    }`}
                  >
                    {r === "VENDOR" ? "Quán" : r === "SHIPPER" ? "Shipper" : "Admin"}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={logout}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E6DFD3] bg-white px-3 text-xs font-bold text-[#16213E] transition hover:border-[#16213E]"
            >
              <LogOut className="h-3.5 w-3.5 text-[#52607A]" aria-hidden="true" />
              <span>Thoát</span>
            </button>
          </div>
        </div>

        {/* Bộ chuyển vai trò Sandbox trên Mobile */}
        {session.isSandboxMode && (
          <div className="border-t border-[#E6DFD3] bg-[#F5F1E9]/60 px-3 py-1.5 md:hidden">
            <div
              className="grid grid-cols-3 gap-1 rounded-xl border border-[#E6DFD3] bg-white p-1"
              aria-label="Chuyển vai trò Sandbox"
            >
              {(["VENDOR", "SHIPPER", "ADMIN"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => enterSandboxRole(r)}
                  className={`h-9 rounded-lg text-xs font-extrabold transition ${
                    session.user.role === r
                      ? "bg-[#16213E] text-white"
                      : "text-[#52607A] hover:text-[#16213E]"
                  }`}
                >
                  {r === "VENDOR" ? "Quán" : r === "SHIPPER" ? "Shipper" : "Admin"}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Thanh điều hướng Admin */}
        {session.user.role === "ADMIN" && (
          <nav
            aria-label="Điều hướng phân hệ Quản trị"
            className="border-t border-[#E6DFD3] bg-[#FAF9F5]"
          >
            <div className="no-scrollbar mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-3 py-2 sm:px-4">
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeAdminSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectAdminSection(item.id)}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition ${
                      active
                        ? "bg-[#D85A2A] text-white shadow-2xs"
                        : "border border-[#E6DFD3] bg-white text-[#52607A] hover:border-[#16213E] hover:text-[#16213E]"
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${active ? "text-white" : "text-[#52607A]"}`}
                      aria-hidden="true"
                    />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-3 py-3.5 sm:px-4 sm:py-4">{children}</main>

      {session.user.role === "ADMIN" && (
        <CommandPaletteModal
          open={cmdOpen}
          onClose={() => setCmdOpen(false)}
          onSelectSection={onSelectAdminSection}
          onQuickPrintAll={() => {
            const allLabels = SANDBOX_VENDOR_ORDERS.flatMap((o) => o.paper_labels);
            printThermalLabels(allLabels, "LHU PRINT QUEUE");
          }}
        />
      )}
    </div>
  );
}
