import { z } from "zod";
import {
  IsoDateSchema,
  SafeHttpUrlSchema,
  UuidSchema,
  VndAmountSchema,
} from "./common.js";

/**
 * Tách rõ 2 nguồn hàng theo quy tắc nghiệp vụ:
 * - LHU_RETAIL: Kho bán lẻ tự nhập (bán xuyên suốt theo tồn kho SKU).
 * - PARTNER_FOOD: Đồ ăn chế biến từ quán đối tác (bán theo khung giờ & giới hạn suất đợt).
 */
export const PRODUCT_SOURCE_TYPES = [
  "LHU_RETAIL",
  "PARTNER_FOOD",
  "STUDENT_SHOP",
] as const;
export const ProductSourceTypeSchema = z.enum(PRODUCT_SOURCE_TYPES);
export type ProductSourceType = z.infer<typeof ProductSourceTypeSchema>;

export const PRODUCT_ORIGIN_TYPES = [
  "STANDARD",
  "HANDMADE",
  "HOMEMADE_FOOD",
  "RESELL_IMPORT",
  "SECONDHAND",
] as const;
export const ProductOriginTypeSchema = z.enum(PRODUCT_ORIGIN_TYPES);
export type ProductOriginType = z.infer<typeof ProductOriginTypeSchema>;

/** 4 ngành hàng cốt lõi (hệ thống vẫn hỗ trợ mở rộng thêm danh mục tiện ích sinh viên). */
export const CORE_CATEGORY_SLUGS = [
  "food",
  "drinks",
  "snacks",
  "stationery",
] as const;
export const CoreCategorySlugSchema = z.enum(CORE_CATEGORY_SLUGS);
export type CoreCategorySlug = z.infer<typeof CoreCategorySlugSchema>;

/** 3 mức lọc nhanh theo túi tiền sinh viên trên màn hình đầu tiên Customer PWA. */
export const BUDGET_FILTER_TIERS = [
  "UNDER_20K",
  "FROM_20K_TO_35K",
  "END_OF_MONTH",
] as const;
export const BudgetFilterTierSchema = z.enum(BUDGET_FILTER_TIERS);
export type BudgetFilterTier = z.infer<typeof BudgetFilterTierSchema>;

/** Các nhu cầu gợi ý combo của Plugin C (LHU Smart Combo). */
export const COMBO_NEED_TAGS = [
  "EXAM_ROOM",
  "RAINY_DAY",
  "END_OF_MONTH",
  "LUNCH",
  "STUDY_GROUP",
] as const;
export const ComboNeedTagSchema = z.enum(COMBO_NEED_TAGS);
export type ComboNeedTag = z.infer<typeof ComboNeedTagSchema>;

export const CategorySchema = z.object({
  id: UuidSchema,
  slug: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, "Slug danh mục chỉ gồm chữ thường, số và dấu gạch ngang"),
  name: z.string().trim().min(2).max(80),
  color_token: z.string().trim().min(2).max(32),
  icon_name: z.string().trim().min(2).max(40),
  sort_order: z.number().int().min(0).max(1000),
  is_core: z.boolean().default(false),
});
export type Category = z.infer<typeof CategorySchema>;

export const SeedCategoriesResultSchema = z.object({
  created: z.number().int().min(0),
  total: z.number().int().min(0),
});
export type SeedCategoriesResult = z.infer<typeof SeedCategoriesResultSchema>;

export const ProductSchema = z.object({
  id: UuidSchema,
  vendor_id: UuidSchema,
  category_id: UuidSchema,
  source_type: ProductSourceTypeSchema,
  sku: z.string().trim().min(2).max(48).nullable(),
  slug: z.string().trim().min(2).max(160).nullable().optional(),
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(500).nullable(),
  /** Giá gốc tại quán (0% tăng giá) hoặc giá bán lẻ Kho LHU. */
  base_price: VndAmountSchema,
  /** Đơn vị sức chứa giỏ xe quy đổi (VD: Cơm = 2, Nước/Snack/VPP = 1). */
  capacity_units: z.number().int().min(1).max(20),
  image_url: SafeHttpUrlSchema.nullable(),
  gallery_urls: z.array(z.string()).optional(),
  seo_title: z.string().max(160).nullable().optional(),
  seo_description: z.string().max(320).nullable().optional(),
  quick_notes: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  rating_avg: z.number().min(0).max(5).optional(),
  review_count: z.number().int().min(0).optional(),
  sold_today: z.number().int().min(0).optional(),
  moderation_status: z.enum(["PENDING_REVIEW", "APPROVED", "REJECTED"]).optional(),
  moderation_note: z.string().max(300).nullable().optional(),
  origin_type: ProductOriginTypeSchema.optional(),
  stock_qty_simple: z.number().int().min(0).nullable().optional(),
  max_portions: z.number().int().min(0).max(5000).nullable().optional(),
  is_active: z.boolean(),
  deleted_at: z.string().nullable().optional(),
});
export type Product = z.infer<typeof ProductSchema>;

export interface ProductVendorSummary {
  id: string;
  slug: string | null;
  name: string;
  short_name: string;
  vendor_type: string;
  vendor_status: string;
  cover_image_url?: string | null;
  story?: string | null;
}

export interface ProductDetail {
  product: Product;
  category: Category;
  vendor: ProductVendorSummary;
  related_products: Product[];
}

/**
 * Giới hạn suất của quán đối tác theo từng đợt & món.
 * Bất biến: khi mở thêm suất chỉ tăng `max_portions`, không reset `sold_portions` về 0,
 * và tổng `sold_portions + held_portions` không được vượt quá `max_portions`.
 */
export const SlotItemCapSchema = z
  .object({
    id: UuidSchema,
    slot_id: UuidSchema,
    service_date: IsoDateSchema,
    vendor_id: UuidSchema,
    product_id: UuidSchema,
    max_portions: z.number().int().min(0).max(5000),
    sold_portions: z.number().int().min(0).max(5000),
    held_portions: z.number().int().min(0).max(5000),
  })
  .refine((cap) => cap.sold_portions + cap.held_portions <= cap.max_portions, {
    message: "Tổng suất đã bán và đang giữ chỗ không được vượt quá giới hạn đợt",
    path: ["held_portions"],
  });
export type SlotItemCap = z.infer<typeof SlotItemCapSchema>;

/** Tồn kho SKU cho hàng bán lẻ tự nhập của Kho LHU Mini Mart. */
export const InventoryItemSchema = z
  .object({
    product_id: UuidSchema,
    sku: z.string().trim().min(2).max(48),
    stock_qty: z.number().int().min(0).max(100_000),
    held_qty: z.number().int().min(0).max(100_000),
    expiry_date: IsoDateSchema.nullable(),
    cost_price: VndAmountSchema,
  })
  .refine((inv) => inv.held_qty <= inv.stock_qty, {
    message: "Số lượng đang giữ chỗ không được lớn hơn tồn kho thực tế",
    path: ["held_qty"],
  });
export type InventoryItem = z.infer<typeof InventoryItemSchema>;

/** Gợi ý combo đa ngành trả về bởi Plugin C (LHU Smart Combo). */
export const SmartComboItemSchema = z.object({
  product_id: UuidSchema,
  vendor_id: UuidSchema,
  source_type: ProductSourceTypeSchema,
  name: z.string().trim().min(1).max(140),
  qty: z.number().int().min(1).max(20),
  unit_price: VndAmountSchema,
  capacity_units: z.number().int().min(1).max(20),
});
export type SmartComboItem = z.infer<typeof SmartComboItemSchema>;

export const SmartComboSuggestionSchema = z.object({
  combo_id: z.string().trim().min(2).max(64),
  title: z.string().trim().min(2).max(120),
  need_tag: ComboNeedTagSchema,
  budget_tier: BudgetFilterTierSchema,
  items: z.array(SmartComboItemSchema).min(1).max(10),
  total_price_vnd: VndAmountSchema,
  total_capacity_units: z.number().int().min(1).max(100),
  reason: z.string().trim().min(2).max(240),
});
export type SmartComboSuggestion = z.infer<typeof SmartComboSuggestionSchema>;
