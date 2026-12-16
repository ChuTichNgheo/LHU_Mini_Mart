import { Command } from "cmdk";
import {
  Boxes,
  Landmark,
  Map,
  Printer,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  Tag,
  Terminal,
  Truck,
  X,
} from "lucide-react";
import { useEffect } from "react";
import type { AdminSection } from "../../components/ManagementLayout";

interface CommandPaletteModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onSelectSection: (section: AdminSection) => void;
  readonly onQuickPrintAll?: () => void;
}

const QUICK_SECTIONS: ReadonlyArray<{
  id: AdminSection;
  label: string;
  keywords: string;
  icon: typeof Map;
}> = [
  { id: "map-dashboard", label: "Bản đồ Công nghệ LHU (Command Center)", keywords: "map ban do radar heatmap", icon: Map },
  { id: "moderation", label: "Duyệt Shop SV, Sản phẩm & Đánh giá O2O", keywords: "duyet shop sinh vien review moderation", icon: ShieldCheck },
  { id: "cms-seo", label: "CMS Kéo-thả WebP & Blog SEO Studio", keywords: "cms blog seo serp webp revalidate", icon: Sparkles },
  { id: "allocation", label: "Phân bổ động & Khóa đợt", keywords: "slot dot giao phan bo", icon: SlidersHorizontal },
  { id: "deliveries", label: "Điều phối giao hàng & Trạm A–F", keywords: "shipper tram giao", icon: Truck },
  { id: "inventory", label: "Kho SKU & Suất món", keywords: "kho ton kho sku", icon: Boxes },
  { id: "vendors", label: "Quản lý Quán đối tác & ATTP", keywords: "quan vendor attp", icon: Store },
  { id: "promotions", label: "Mã giảm giá & Khuyến mãi", keywords: "coupon voucher giam gia", icon: Tag },
  { id: "finance", label: "Đối soát tài chính 95/5 (Recharts + CSV)", keywords: "tien doi soat finance csv recharts", icon: Landmark },
  { id: "dev-console", label: "Dev Console (Telemetry, Webhook, Backup)", keywords: "dev console telemetry webhook telegram backup flag", icon: Terminal },
];

export function CommandPaletteModal({
  open,
  onClose,
  onSelectSection,
  onQuickPrintAll,
}: CommandPaletteModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === "Escape" && open) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#16213E]/55 px-3 pt-16 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Lệnh điều hành nhanh Admin LHU">
          <div className="flex items-center gap-2 border-b border-[#D8E2EE] bg-white px-4 py-3">
            <Search className="h-4 w-4 text-[#D85A2A]" aria-hidden="true" />
            <Command.Input
              autoFocus
              placeholder="Gõ lệnh nhanh: bản đồ, đối soát, in tem nhiệt..."
              className="w-full bg-transparent text-sm font-semibold text-[#16213E] placeholder:text-[#8492A6] focus:outline-none"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp lệnh"
              className="rounded-lg p-1 text-[#52607A] hover:bg-[#EDF3FA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <Command.List className="max-h-80 overflow-y-auto p-2 text-sm">
            <Command.Empty className="py-8 text-center text-xs font-semibold text-[#52607A]">
              Không tìm thấy lệnh phù hợp.
            </Command.Empty>

            <Command.Group
              heading="Chuyển phân hệ điều hành"
              className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#52607A]"
            >
              {QUICK_SECTIONS.map((sec) => {
                const Icon = sec.icon;
                return (
                  <Command.Item
                    key={sec.id}
                    value={`${sec.label} ${sec.keywords}`}
                    onSelect={() => {
                      onSelectSection(sec.id);
                      onClose();
                    }}
                    className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#16213E] aria-selected:bg-[#16213E] aria-selected:text-white"
                  >
                    <Icon className="h-4 w-4 text-[#D85A2A]" aria-hidden="true" />
                    <span>{sec.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>

            {onQuickPrintAll && (
              <Command.Group
                heading="Thao tác nhanh"
                className="mt-2 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#52607A]"
              >
                <Command.Item
                  value="in tem nhiet 4 o print queue"
                  onSelect={() => {
                    onQuickPrintAll();
                    onClose();
                  }}
                  className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#16213E] aria-selected:bg-[#D85A2A] aria-selected:text-white"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  <span>In hàng loạt tem nhiệt 4 ô trong đợt (Print Queue)</span>
                </Command.Item>
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
