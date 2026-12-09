import {
  BudgetFilterTierSchema,
  ComboNeedTagSchema,
  SmartComboSuggestionSchema,
  type BudgetFilterTier,
  type CampusStatus,
  type ComboNeedTag,
  type ProductSourceType,
  type SmartComboItem,
  type SmartComboSuggestion,
  type VendorStatus,
} from "@lhu-mini-mart/shared-types";
import { BUDGET_TIER_LIMITS_VND } from "../constants.js";

/** Dữ liệu sản phẩm thực tế (từ tồn kho SKU Kho LHU hoặc suất đợt Quán đối tác) đưa vào Plugin C. */
export interface ComboProductCandidate {
  readonly product_id: string;
  readonly vendor_id: string;
  readonly source_type: ProductSourceType;
  /** Slug ngành hàng: `food`, `drinks`, `snacks`, `stationery` hoặc danh mục tiện ích mở rộng. */
  readonly category_slug: string;
  readonly name: string;
  readonly base_price: number;
  readonly capacity_units: number;
  /** Số lượng/suất thực tế còn lại (đã trừ held_qty / held_portions). */
  readonly available_qty: number;
  readonly is_active: boolean;
  readonly campus_status: CampusStatus;
  readonly vendor_status: VendorStatus;
}

export interface SuggestSmartCombosInput {
  readonly candidates: readonly ComboProductCandidate[];
  readonly budgetTier: BudgetFilterTier;
  readonly needTag: ComboNeedTag;
  /** Sức chứa giỏ xe còn lại của Shipper trong đợt (tùy chọn để không gợi ý combo vượt tải). */
  readonly remainingBasketUnits?: number;
  readonly maxSuggestions?: number;
}

interface NeedBlueprint {
  readonly titlePrefix: string;
  readonly primaryCategories: readonly string[];
  readonly secondaryCategories: readonly string[];
  readonly reasonTemplate: string;
}

const NEED_BLUEPRINTS: Readonly<Record<ComboNeedTag, NeedBlueprint>> = {
  EXAM_ROOM: {
    titlePrefix: "Combo Phòng Thi",
    primaryCategories: ["stationery"],
    secondaryCategories: ["drinks", "snacks"],
    reasonTemplate: "Sẵn kho LHU — đủ đồ dùng học tập và tiếp sức nhanh trước giờ vào phòng thi.",
  },
  RAINY_DAY: {
    titlePrefix: "Combo Trời Mưa LHU",
    primaryCategories: ["food", "stationery"],
    secondaryCategories: ["drinks", "snacks"],
    reasonTemplate: "Nhận gọn 1 lượt tại trạm sân trường, không cần ra ngoài khi trời mưa Biên Hòa.",
  },
  END_OF_MONTH: {
    titlePrefix: "Combo Cứu Đói Cuối Tháng",
    primaryCategories: ["food", "snacks"],
    secondaryCategories: ["drinks", "snacks"],
    reasonTemplate: "Tối ưu no bụng với chi phí siêu tiết kiệm theo đúng giá gốc sinh viên.",
  },
  LUNCH: {
    titlePrefix: "Combo Ăn Trưa Đủ Bữa",
    primaryCategories: ["food"],
    secondaryCategories: ["drinks", "snacks"],
    reasonTemplate: "Ghép món nóng từ quán đối tác (0% tăng giá) kèm nước uống sẵn tại kho LHU.",
  },
  STUDY_GROUP: {
    titlePrefix: "Combo Học Nhóm",
    primaryCategories: ["snacks", "stationery"],
    secondaryCategories: ["drinks", "stationery"],
    reasonTemplate: "Đủ snack, nước giải khát và dụng cụ học tập cho buổi làm đồ án nhóm.",
  },
};

function isCandidateSellable(c: ComboProductCandidate): boolean {
  return (
    c.is_active &&
    c.available_qty > 0 &&
    c.campus_status === "ACTIVE" &&
    c.vendor_status === "OPEN" &&
    c.base_price >= 0 &&
    c.capacity_units >= 1
  );
}

function toComboItem(c: ComboProductCandidate): SmartComboItem {
  return {
    product_id: c.product_id,
    vendor_id: c.vendor_id,
    source_type: c.source_type,
    name: c.name,
    qty: 1,
    unit_price: c.base_price,
    capacity_units: c.capacity_units,
  };
}

function buildComboKey(items: readonly ComboProductCandidate[]): string {
  return items
    .map((i) => i.product_id)
    .sort()
    .join("|");
}

interface ScoredCandidateCombo {
  readonly items: readonly ComboProductCandidate[];
  readonly totalPrice: number;
  readonly totalCapacity: number;
  readonly score: number;
}

/**
 * Plugin C — `LHU Smart Combo`:
 * Ghép combo đa ngành (*Đồ ăn quán đối tác + Nước/Snack/VPP Kho LHU*) theo ngân sách & nhu cầu
 * chỉ từ dữ liệu tồn kho/suất còn thật.
 */
export function suggestSmartCombos(
  input: SuggestSmartCombosInput
): SmartComboSuggestion[] {
  const budgetTier = BudgetFilterTierSchema.parse(input.budgetTier);
  const needTag = ComboNeedTagSchema.parse(input.needTag);
  const maxSuggestions = Math.max(1, Math.min(10, input.maxSuggestions ?? 3));
  const maxBudget = BUDGET_TIER_LIMITS_VND[budgetTier].max;
  const minBudget = BUDGET_TIER_LIMITS_VND[budgetTier].min;
  const maxCapacity = input.remainingBasketUnits ?? Number.POSITIVE_INFINITY;

  const sellable = input.candidates
    .filter(isCandidateSellable)
    .sort((a, b) => a.base_price - b.base_price);

  if (sellable.length === 0) {
    return [];
  }

  const blueprint = NEED_BLUEPRINTS[needTag];
  const primaryPool = sellable.filter((c) =>
    blueprint.primaryCategories.includes(c.category_slug)
  );
  const secondaryPool = sellable.filter((c) =>
    blueprint.secondaryCategories.includes(c.category_slug)
  );

  const seen = new Set<string>();
  const scored: ScoredCandidateCombo[] = [];

  const tryRegister = (items: readonly ComboProductCandidate[]) => {
    if (items.length === 0) return;
    const key = buildComboKey(items);
    if (seen.has(key)) return;

    const totalPrice = items.reduce((sum, i) => sum + i.base_price, 0);
    const totalCapacity = items.reduce((sum, i) => sum + i.capacity_units, 0);

    if (totalPrice > maxBudget || totalCapacity > maxCapacity) {
      return;
    }

    seen.add(key);

    // Điểm xếp hạng: ưu tiên ghép đa ngành (2 nguồn hàng / 2 danh mục) & tối ưu sát ngân sách
    const uniqueCategories = new Set(items.map((i) => i.category_slug)).size;
    const uniqueSources = new Set(items.map((i) => i.source_type)).size;
    const inTargetBandBonus = totalPrice >= minBudget ? 25 : 0;
    const multiCategoryBonus = uniqueCategories > 1 ? 30 : 0;
    const crossSourceBonus = uniqueSources > 1 ? 20 : 0;
    const budgetEfficiency =
      needTag === "END_OF_MONTH"
        ? Math.max(0, 20 - (totalPrice / Math.max(1, maxBudget)) * 10)
        : (totalPrice / Math.max(1, maxBudget)) * 20;

    scored.push({
      items,
      totalPrice,
      totalCapacity,
      score: inTargetBandBonus + multiCategoryBonus + crossSourceBonus + budgetEfficiency,
    });
  };

  // 1. Ưu tiên ghép cặp đa ngành (Primary + Secondary)
  for (const primary of primaryPool) {
    for (const secondary of secondaryPool) {
      if (primary.product_id === secondary.product_id) continue;
      tryRegister([primary, secondary]);
    }
  }

  // 2. Bổ sung phương án 1 món chủ lực (phòng khi ngân sách < 20k chỉ đủ 1 món hoặc kho chỉ còn 1 nhóm)
  for (const primary of primaryPool) {
    tryRegister([primary]);
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.totalPrice - b.totalPrice;
  });

  return scored.slice(0, maxSuggestions).map((entry, idx) => {
    const namesSummary = entry.items.map((i) => i.name).join(" + ");
    return SmartComboSuggestionSchema.parse({
      combo_id: `combo_${needTag.toLowerCase()}_${budgetTier.toLowerCase()}_${idx + 1}`,
      title: `${blueprint.titlePrefix}: ${namesSummary}`.slice(0, 120),
      need_tag: needTag,
      budget_tier: budgetTier,
      items: entry.items.map(toComboItem),
      total_price_vnd: entry.totalPrice,
      total_capacity_units: entry.totalCapacity,
      reason: blueprint.reasonTemplate,
    });
  });
}
