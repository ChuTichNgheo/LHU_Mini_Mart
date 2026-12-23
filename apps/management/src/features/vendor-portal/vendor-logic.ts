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
  readonly category_id?: string;
  readonly ai_note?: string | null;
}

export interface DraftConfidenceBadge {
  readonly label: string;
  readonly tone: "memory" | "detected" | "warn";
}

/**
 * Phân biệt rõ món thật đã khớp trí nhớ quán vs món mới AI nhận diện từ ảnh:
 * chỉ hiện "AI khớp trí nhớ quán" khi `matched_memory_id` thực sự tồn tại.
 */
export function getDraftConfidenceBadge(
  item: Pick<EditableMenuDraft, "confidence" | "matched_memory_id">
): DraftConfidenceBadge {
  if (item.confidence === "HIGH" && item.matched_memory_id) {
    return { label: "AI khớp trí nhớ quán", tone: "memory" };
  }
  if (item.confidence === "HIGH") {
    return { label: "AI nhận diện món mới", tone: "detected" };
  }
  if (item.confidence === "MEDIUM") {
    return { label: "AI gợi ý — kiểm tra lại", tone: "warn" };
  }
  return { label: "Nhập / sửa thông tin món", tone: "warn" };
}

/**
 * Guardrail 4 lớp cho bản nháp AI Chụp ảnh Menu:
 * - Luôn giữ trạng thái `DRAFT` trước khi chủ quán bấm `MỞ BÁN TẤT CẢ`.
 * - Kiểm tra thân thiện tên món, giá bán, số suất (không chặn chết bằng lỗi cấu trúc khó hiểu).
 */
export function validateDraftsReadyToPublish(
  drafts: readonly EditableMenuDraft[],
  options?: { readonly requireCategory?: boolean; readonly hasCategories?: boolean }
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (drafts.length === 0) {
    return { ok: false, reason: "Chưa có món nào trong bản nháp để mở bán." };
  }

  for (const [idx, item] of drafts.entries()) {
    const label = item.detected_name.trim() || `món #${idx + 1}`;

    if (item.status !== "DRAFT") {
      return {
        ok: false,
        reason: `Món "${label}" phải ở trạng thái Bản nháp (DRAFT) trước khi mở bán.`,
      };
    }

    if (item.detected_name.trim().length < 2) {
      return {
        ok: false,
        reason: `Vui lòng nhập tên cho món #${idx + 1} (tối thiểu 2 ký tự).`,
      };
    }

    if (!item.confirmed_price_vnd || item.confirmed_price_vnd < 1_000) {
      return {
        ok: false,
        reason: `Vui lòng nhập hoặc chọn giá bán cho món "${label}" (tối thiểu 1.000đ).`,
      };
    }

    if (!Number.isInteger(item.max_portions) || item.max_portions < 1) {
      return {
        ok: false,
        reason: `Giới hạn suất của món "${label}" phải từ 1 suất trở lên.`,
      };
    }

    if (options?.requireCategory && !item.category_id?.trim()) {
      return {
        ok: false,
        reason:
          options.hasCategories === false
            ? "Hệ thống chưa có danh mục món ăn. Hãy bấm Tải lại danh mục hoặc báo Admin khởi tạo danh mục mặc định."
            : `Vui lòng chọn danh mục cho món "${label}".`,
      };
    }

    // Nếu có URL khác blob/http/https/media thì kiểm tra nhẹ qua schema (giữ an toàn XSS)
    const rawUrl = item.cropped_image_url.trim();
    const isSafeUrl =
      rawUrl.startsWith("https://") ||
      rawUrl.startsWith("http://") ||
      rawUrl.startsWith("/media/") ||
      rawUrl.startsWith("blob:");
    if (!isSafeUrl) {
      const schemaCheck = AiMenuDraftItemSchema.shape.cropped_image_url.safeParse(rawUrl);
      if (!schemaCheck.success) {
        return {
          ok: false,
          reason: `Ảnh của món "${label}" chưa hợp lệ. Vui lòng tải lại ảnh.`,
        };
      }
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
