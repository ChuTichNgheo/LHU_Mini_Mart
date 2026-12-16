import {
  calculateBatchShippingFee,
  type ShippingFeeBreakdown,
} from "@lhu-mini-mart/lhu-delivery-engine";
import type { Product, ProductSourceType } from "@lhu-mini-mart/shared-types";

export interface CartLineItem {
  product: Product;
  qty: number;
  customer_note?: string;
}

export interface VendorCartGroup {
  vendor_id: string;
  source_type: ProductSourceType;
  items: CartLineItem[];
  subtotal_vnd: number;
}

export interface CartTotals {
  itemsCount: number;
  capacityUnits: number;
  itemsSubtotalVnd: number;
  shippingFeeVnd: number;
  shippingBreakdown: ShippingFeeBreakdown | null;
  discountVnd: number;
  finalTotalVnd: number;
}

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.max(0, Math.round(amount)))}đ`;
}

export function groupCartByVendor(items: readonly CartLineItem[]): VendorCartGroup[] {
  const groups = new Map<string, VendorCartGroup>();

  for (const line of items) {
    if (line.qty <= 0) continue;
    const existing = groups.get(line.product.vendor_id);
    const lineTotal = line.product.base_price * line.qty;
    if (existing) {
      existing.items.push(line);
      existing.subtotal_vnd += lineTotal;
    } else {
      groups.set(line.product.vendor_id, {
        vendor_id: line.product.vendor_id,
        source_type: line.product.source_type,
        items: [line],
        subtotal_vnd: lineTotal,
      });
    }
  }

  return Array.from(groups.values());
}

export function computeCartTotals(
  items: readonly CartLineItem[],
  discountVnd = 0
): CartTotals {
  let itemsCount = 0;
  let capacityUnits = 0;
  let itemsSubtotalVnd = 0;

  for (const line of items) {
    if (line.qty <= 0) continue;
    itemsCount += line.qty;
    capacityUnits += line.product.capacity_units * line.qty;
    itemsSubtotalVnd += line.product.base_price * line.qty;
  }

  const vendorGroups = groupCartByVendor(items);
  let shippingBreakdown: ShippingFeeBreakdown | null = null;
  let shippingFeeVnd = 0;

  if (vendorGroups.length > 0) {
    const [primary, ...additional] = vendorGroups;
    const result = calculateBatchShippingFee({
      mode: "BATCH",
      primaryVendorId: primary.vendor_id,
      additionalOrderVendorIds: additional.map((g) => g.vendor_id),
    });
    if (result.ok) {
      shippingBreakdown = result;
      shippingFeeVnd = result.totalShippingFeeVnd;
    }
  }

  const appliedDiscount = Math.min(Math.max(0, discountVnd), itemsSubtotalVnd);
  const finalTotalVnd = Math.max(0, itemsSubtotalVnd - appliedDiscount) + shippingFeeVnd;

  return {
    itemsCount,
    capacityUnits,
    itemsSubtotalVnd,
    shippingFeeVnd,
    shippingBreakdown,
    discountVnd: appliedDiscount,
    finalTotalVnd,
  };
}
