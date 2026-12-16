import {
  AiMenuDraftItemSchema,
  PaperLabelSchema,
  type AiMenuDraftItem,
  type PaperLabel,
} from "@lhu-mini-mart/shared-types";
import type { SandboxVendorOrderCard } from "../../lib/sandbox-data";

export interface DishBatchSummary {
  readonly product_id: string;
  readonly product_name: string;
  readonly total_qty: number;
  readonly order_count: number;
}

/**
 * Gom tổng số phần từng món cần nấu 1 lượt cho Tab `CẦN LÀM NGAY`.
 * Chỉ gom các đơn đang `PENDING` hoặc `ACCEPTED` (chưa đóng túi xong).
 */
export function aggregatePendingDishes(
  orders: readonly SandboxVendorOrderCard[]
): DishBatchSummary[] {
  const map = new Map<string, { product_name: string; total_qty: number; orderIds: Set<string> }>();

  for (const order of orders) {
    if (order.prep_status !== "PENDING" && order.prep_status !== "ACCEPTED") {
      continue;
    }
    for (const item of order.items) {
      const effectiveQty = Math.max(0, item.qty - item.missing_qty);
      if (effectiveQty === 0) continue;
      const existing = map.get(item.product_id);
      if (existing) {
        existing.total_qty += effectiveQty;
        existing.orderIds.add(order.id);
      } else {
        map.set(item.product_id, {
          product_name: item.product_name,
          total_qty: effectiveQty,
          orderIds: new Set([order.id]),
        });
      }
    }
  }

  return Array.from(map.entries())
    .map(([product_id, info]) => ({
      product_id,
      product_name: info.product_name,
      total_qty: info.total_qty,
      order_count: info.orderIds.size,
    }))
    .sort((a, b) => b.total_qty - a.total_qty);
}

/**
 * Kiểm tra đơn có quá ngưỡng 5 phút chưa bấm `NHẬN ĐƠN` để bật cảnh báo Hybrid Override.
 */
export function isHybridAlertTriggered(
  order: Pick<SandboxVendorOrderCard, "prep_status" | "created_at">,
  nowMs: number = Date.now(),
  thresholdMinutes = 5
): boolean {
  if (order.prep_status !== "PENDING") return false;
  const created = Date.parse(order.created_at);
  if (Number.isNaN(created)) return false;
  return nowMs - created >= thresholdMinutes * 60_000;
}

export interface VendorEarningsSummary {
  readonly completed_count: number;
  readonly gross_vnd: number;
  readonly commission_vnd: number;
  readonly net_vendor_vnd: number;
}

/** Tính tổng tiền quán thực nhận (`95%`) cho Tab `ĐÃ XONG & TIỀN HÔM NAY`. */
export function summarizeVendorEarnings(
  orders: readonly SandboxVendorOrderCard[]
): VendorEarningsSummary {
  let completed_count = 0;
  let gross_vnd = 0;
  let commission_vnd = 0;
  let net_vendor_vnd = 0;

  for (const order of orders) {
    if (order.prep_status !== "READY") continue;
    completed_count += 1;
    gross_vnd += order.subtotal;
    commission_vnd += order.commission_amount;
    net_vendor_vnd += order.net_vendor_amount;
  }

  return { completed_count, gross_vnd, commission_vnd, net_vendor_vnd };
}

export interface EditableMenuDraft extends AiMenuDraftItem {
  readonly confirmed_price_vnd: number | null;
  readonly max_portions: number;
}

/**
 * Guardrail 4 lớp (Phiên 1 & Phiên 3):
 * - Mọi bản ghi AI trả về bắt buộc mang trạng thái `DRAFT` (validate bằng `AiMenuDraftItemSchema`).
 * - Chỉ cho phép bấm `MỞ BÁN TẤT CẢ` khi tất cả món trong bản nháp đã được chủ quán chốt giá (> 0đ)
 *   và chốt số suất hợp lệ (>= 1).
 */
export function validateDraftsReadyToPublish(
  drafts: readonly EditableMenuDraft[]
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (drafts.length === 0) {
    return { ok: false, reason: "Chưa có món nào trong bản nháp để mở bán." };
  }

  for (const item of drafts) {
    const schemaCheck = AiMenuDraftItemSchema.safeParse({
      draft_id: item.draft_id,
      vendor_id: item.vendor_id,
      status: item.status,
      detected_name: item.detected_name,
      matched_memory_id: item.matched_memory_id,
      confidence: item.confidence,
      suggested_price_vnd: item.suggested_price_vnd,
      quick_price_options_vnd: item.quick_price_options_vnd,
      suggested_max_portions: item.suggested_max_portions,
      cropped_image_url: item.cropped_image_url,
      bounding_box: item.bounding_box,
    });
    if (!schemaCheck.success) {
      return {
        ok: false,
        reason: `Món "${item.detected_name}" vi phạm cấu trúc DRAFT an toàn của hệ thống.`,
      };
    }

    if (!item.confirmed_price_vnd || item.confirmed_price_vnd < 5_000) {
      return {
        ok: false,
        reason: `Vui lòng chọn giá bán cho món "${item.detected_name}" trước khi mở bán.`,
      };
    }

    if (!Number.isInteger(item.max_portions) || item.max_portions < 1) {
      return {
        ok: false,
        reason: `Giới hạn suất của món "${item.detected_name}" phải từ 1 suất trở lên.`,
      };
    }
  }

  return { ok: true };
}

/**
 * Bảo đảm Tem giấy tuân thủ Privacy-by-Design (không chứa MSSV/tên/SĐT).
 */
export function verifyPrivacySafePaperLabel(label: unknown): PaperLabel {
  return PaperLabelSchema.parse(label);
}
