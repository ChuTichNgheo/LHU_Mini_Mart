import { Command } from "cmdk";
import {
  Boxes,
  ClipboardList,
  FileText,
  Landmark,
  Map as MapIcon,
  MapPin,
  Printer,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Tag,
  Truck,
  X,
} from "lucide-react";
import { useEffect, useMemo } from "react";
import type { AdminSection } from "../../components/ManagementLayout";
import { useFeatureFlags } from "../../lib/feature-flags-context";

interface CommandPaletteModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onSelectSection: (section: AdminSection) => void;
  readonly onQuickPrintAll?: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
  onSelectSection,
  onQuickPrintAll,
}: CommandPaletteModalProps) {
  const { flags } = useFeatureFlags();

  const quickSections = useMemo(() => {
    const all: Array<{
      id: AdminSection;
      label: string;
      keywords: string;
      icon: typeof ClipboardList;
      visible: boolean;
    }> = [
      {
        id: "orders",
        label: "Đơn hàng — Bảng điều phối trực tiếp",
        keywords: "don hang orders dispatch sla tiep quan",
        icon: ClipboardList,
        visible: true,
      },
      {
        id: "vendors",
        label: "Quán đối tác & Hồ sơ ATTP",
        keywords: "quan vendor doi tac attp",
        icon: Store,
        visible: true,
      },
      {
        id: "inventory",
        label: "Kho LHU (SKU & Suất quán)",
        keywords: "kho ton kho sku suat",
        icon: Boxes,
        visible: true,
      },
      {
        id: "allocation",
        label: "Cơ sở & Trạm (Phân bổ động)",
        keywords: "co so tram slot dot giao phan bo",
        icon: MapPin,
        visible: true,
      },
      {
        id: "deliveries",
        label: "Điều phối giao & Cấp ngăn A–F",
        keywords: "shipper tram giao ngan a f",
        icon: Truck,
        visible: true,
      },
      {
        id: "finance",
        label: "Đối soát tài chính (95/5 & CSV)",
        keywords: "tien doi soat finance csv",
        icon: Landmark,
        visible: true,
      },
      {
        id: "dev-console",
        label: "Cấu hình (Feature Flags, Telemetry, Webhook)",
        keywords: "cau hinh config feature flags telemetry webhook backup",
        icon: Settings,
        visible: true,
      },
      {
        id: "campus-map",
        label: "Bản đồ LHU (MapLibre)",
        keywords: "map ban do radar heatmap",
        icon: MapIcon,
        visible: flags.enable_admin_map_home,
      },
      {
        id: "moderation",
        label: "Kiểm duyệt Shop SV & Đánh giá",
        keywords: "duyet shop sinh vien review moderation",
        icon: ShieldCheck,
        visible: flags.enable_student_shop || flags.enable_reviews,
      },
      {
        id: "promotions",
        label: "Khuyến mãi & Mã giảm giá",
        keywords: "coupon voucher giam gia khuyen mai",
        icon: Tag,
        visible: flags.enable_promotions,
      },
      {
        id: "cms-seo",
        label: "CMS & Blog SEO",
        keywords: "cms blog seo serp webp revalidate",
        icon: FileText,
        visible: flags.enable_blog_cms,
      },
    ];
    return all.filter((s) => s.visible);
  }, [flags]);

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
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#111827]/50 px-3 pt-16 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Lệnh điều hành nhanh Admin LHU">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] bg-white px-4 py-3">
            <Search className="h-4 w-4 text-[#0A4396]" aria-hidden="true" />
            <Command.Input
              autoFocus
              placeholder="Gõ lệnh nhanh: đơn hàng, đối soát, cấu hình, in tem..."
              className="w-full bg-transparent text-sm font-medium text-[#111827] placeholder:text-[#94A3B8] focus:outline-none"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp lệnh"
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F7FA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <Command.List className="max-h-80 overflow-y-auto p-2 text-sm">
            <Command.Empty className="py-8 text-center text-xs font-medium text-[#64748B]">
              Không tìm thấy lệnh phù hợp.
            </Command.Empty>

            <Command.Group
              heading="Chuyển phân hệ điều hành"
              className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B]"
            >
              {quickSections.map((sec) => {
                const Icon = sec.icon;
                return (
                  <Command.Item
                    key={sec.id}
                    value={`${sec.label} ${sec.keywords}`}
                    onSelect={() => {
                      onSelectSection(sec.id);
                      onClose();
                    }}
                    className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-[#111827] aria-selected:bg-[#0A4396] aria-selected:text-white"
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{sec.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>

            {onQuickPrintAll && (
              <Command.Group
                heading="Thao tác nhanh"
                className="mt-2 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B]"
              >
                <Command.Item
                  value="in tem nhiet 4 o print queue"
                  onSelect={() => {
                    onQuickPrintAll();
                    onClose();
                  }}
                  className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-[#111827] aria-selected:bg-[#0A4396] aria-selected:text-white"
                >
                  <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>In hàng loạt tem nhiệt 4 ô trong đợt</span>
                </Command.Item>
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
