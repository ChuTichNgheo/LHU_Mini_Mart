import {
  BookOpen,
  Cookie,
  CupSoda,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

export type CoreIndustryKey = "FOOD" | "DRINK" | "SNACK" | "STATIONERY";

export interface CategoryVisualToken {
  key: CoreIndustryKey;
  label: string;
  shortLabel: string;
  sourceHint: string;
  icon: LucideIcon;
  badgeClass: string;
  borderClass: string;
  iconColorClass: string;
  ctaBgClass: string;
  surfaceClass: string;
}

/**
 * Token hiển thị tối giản cho 4 ngành hàng cốt lõi (Royal Blue Minimalist).
 * Chuẩn hóa 100% icon nét mảnh lucide-react và bảng màu thương hiệu #0A4396 / #EBF3FF.
 */
export const CATEGORY_VISUAL_TOKENS: Record<CoreIndustryKey, CategoryVisualToken> = {
  FOOD: {
    key: "FOOD",
    label: "Cơm & Đồ ăn",
    shortLabel: "Đồ ăn",
    sourceHint: "Quán đối tác · 0% đội giá",
    icon: UtensilsCrossed,
    badgeClass: "bg-[#EBF3FF] text-[#0A4396] border-[#BFDBFE]",
    borderClass: "border-[#E5E7EB]",
    iconColorClass: "text-[#0A4396]",
    ctaBgClass: "bg-[#0A4396] hover:bg-[#08357A]",
    surfaceClass: "bg-[#F5F7FA]",
  },
  DRINK: {
    key: "DRINK",
    label: "Nước uống",
    shortLabel: "Nước uống",
    sourceHint: "Kho LHU · Ướp lạnh",
    icon: CupSoda,
    badgeClass: "bg-[#EBF3FF] text-[#0A4396] border-[#BFDBFE]",
    borderClass: "border-[#E5E7EB]",
    iconColorClass: "text-[#0A4396]",
    ctaBgClass: "bg-[#0A4396] hover:bg-[#08357A]",
    surfaceClass: "bg-[#F5F7FA]",
  },
  SNACK: {
    key: "SNACK",
    label: "Ăn vặt",
    shortLabel: "Ăn vặt",
    sourceHint: "Kho LHU · Có sẵn",
    icon: Cookie,
    badgeClass: "bg-[#EBF3FF] text-[#0A4396] border-[#BFDBFE]",
    borderClass: "border-[#E5E7EB]",
    iconColorClass: "text-[#0A4396]",
    ctaBgClass: "bg-[#0A4396] hover:bg-[#08357A]",
    surfaceClass: "bg-[#F5F7FA]",
  },
  STATIONERY: {
    key: "STATIONERY",
    label: "Học tập",
    shortLabel: "Học tập",
    sourceHint: "Kho LHU · Phòng thi",
    icon: BookOpen,
    badgeClass: "bg-[#EBF3FF] text-[#0A4396] border-[#BFDBFE]",
    borderClass: "border-[#E5E7EB]",
    iconColorClass: "text-[#0A4396]",
    ctaBgClass: "bg-[#0A4396] hover:bg-[#08357A]",
    surfaceClass: "bg-[#F5F7FA]",
  },
};

export function resolveCategoryVisual(slugOrName: string): CategoryVisualToken {
  const normalized = slugOrName.toLowerCase();
  if (
    normalized.includes("do-an-vat") ||
    normalized.includes("snack") ||
    normalized.includes("vặt")
  ) {
    return CATEGORY_VISUAL_TOKENS.SNACK;
  }
  if (
    normalized.includes("nuoc") ||
    normalized.includes("drink") ||
    normalized.includes("uống")
  ) {
    return CATEGORY_VISUAL_TOKENS.DRINK;
  }
  if (
    normalized.includes("hoc-tap") ||
    normalized.includes("van-phong") ||
    normalized.includes("stationery") ||
    normalized.includes("dụng")
  ) {
    return CATEGORY_VISUAL_TOKENS.STATIONERY;
  }
  return CATEGORY_VISUAL_TOKENS.FOOD;
}
