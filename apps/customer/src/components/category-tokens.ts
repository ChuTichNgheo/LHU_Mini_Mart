import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import {
  BowlFood,
  Coffee,
  Cookie,
  PencilRuler,
} from "@phosphor-icons/react/dist/ssr";

export type CoreIndustryKey = "FOOD" | "DRINK" | "SNACK" | "STATIONERY";

export interface CategoryVisualToken {
  key: CoreIndustryKey;
  monoCode: string;
  label: string;
  shortLabel: string;
  sourceHint: string;
  icon: PhosphorIcon;
  clayImage: string;
  badgeClass: string;
  borderClass: string;
  iconColorClass: string;
  ctaBgClass: string;
  clayBgClass: string;
}

/**
 * Bảng màu & hình minh họa 3D Clay cho 4 ngành hàng (Cool Blueprint × Warm Cream).
 * Đồng bộ tuyệt đối với 4 màu nhấn: Hổ phách (Đồ ăn), Xanh ngọc sâu (Nước uống),
 * Cam đất Terracotta (Ăn vặt), San hô ấm (Học tập & Phòng thi).
 */
export const CATEGORY_VISUAL_TOKENS: Record<CoreIndustryKey, CategoryVisualToken> = {
  FOOD: {
    key: "FOOD",
    monoCode: "CAT_01 // LOCAL_FOOD",
    label: "Cơm & Đồ ăn",
    shortLabel: "Đồ ăn",
    sourceHint: "Quán đối tác · 0% đội giá",
    icon: BowlFood,
    clayImage: "/images/clay/food.jpg",
    badgeClass: "bg-[#FEF6E7] text-[#9A5E0A] border-[#F6DCA8]",
    borderClass: "border-[#F6DCA8]",
    iconColorClass: "text-[#D98A1F]",
    ctaBgClass: "bg-[#D98A1F] hover:bg-[#B87214]",
    clayBgClass: "bg-[#FAF9F5]",
  },
  DRINK: {
    key: "DRINK",
    monoCode: "CAT_02 // BEVERAGES",
    label: "Nước uống",
    shortLabel: "Nước uống",
    sourceHint: "Kho LHU · Ướp lạnh",
    icon: Coffee,
    clayImage: "/images/clay/drinks.jpg",
    badgeClass: "bg-[#EAF6F4] text-[#175F58] border-[#BDE3DD]",
    borderClass: "border-[#BDE3DD]",
    iconColorClass: "text-[#1F7A72]",
    ctaBgClass: "bg-[#1F7A72] hover:bg-[#175F58]",
    clayBgClass: "bg-[#FAF9F5]",
  },
  SNACK: {
    key: "SNACK",
    monoCode: "CAT_03 // SNACKS",
    label: "Đồ ăn vặt",
    shortLabel: "Ăn vặt",
    sourceHint: "Kho LHU · Có sẵn",
    icon: Cookie,
    clayImage: "/images/clay/snacks.jpg",
    badgeClass: "bg-[#FFF1EB] text-[#B84217] border-[#F8CDBB]",
    borderClass: "border-[#F8CDBB]",
    iconColorClass: "text-[#D85A2A]",
    ctaBgClass: "bg-[#D85A2A] hover:bg-[#BF481C]",
    clayBgClass: "bg-[#FAF9F5]",
  },
  STATIONERY: {
    key: "STATIONERY",
    monoCode: "CAT_04 // STUDY_KIT",
    label: "Học tập & Phòng thi",
    shortLabel: "Học tập",
    sourceHint: "Kho LHU · Giao nhanh",
    icon: PencilRuler,
    clayImage: "/images/clay/stationery.jpg",
    badgeClass: "bg-[#FFF2EE] text-[#B84C32] border-[#F8CFC3]",
    borderClass: "border-[#F8CFC3]",
    iconColorClass: "text-[#E4785B]",
    ctaBgClass: "bg-[#E4785B] hover:bg-[#CC6145]",
    clayBgClass: "bg-[#FAF9F5]",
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
