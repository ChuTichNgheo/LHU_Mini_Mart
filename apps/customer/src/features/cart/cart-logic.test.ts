import type { Product } from "@lhu-mini-mart/shared-types";
import { describe, expect, it } from "vitest";
import { computeCartTotals, formatVnd, groupCartByVendor } from "./cart-logic";

const mockProduct = (overrides: Partial<Product>): Product => ({
  id: "11111111-1111-4111-8111-111111111111",
  vendor_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  category_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  source_type: "PARTNER_FOOD",
  sku: null,
  name: "Cơm sườn",
  description: null,
  base_price: 25000,
  capacity_units: 2,
  image_url: null,
  is_active: true,
  ...overrides,
});

describe("cart-logic", () => {
  it("charges 3.000đ for 1 vendor regardless of item count", () => {
    const p1 = mockProduct({ id: "11111111-1111-4111-8111-111111111111", base_price: 25000 });
    const p2 = mockProduct({ id: "22222222-2222-4222-8222-222222222222", base_price: 10000 });

    const totals = computeCartTotals([
      { product: p1, qty: 1 },
      { product: p2, qty: 2 },
    ]);

    expect(totals.itemsCount).toBe(3);
    expect(totals.itemsSubtotalVnd).toBe(45000);
    expect(totals.shippingFeeVnd).toBe(3000);
    expect(totals.finalTotalVnd).toBe(48000);
  });

  it("charges 3.000đ + 3.000đ when ordering from two different vendors", () => {
    const p1 = mockProduct({
      id: "11111111-1111-4111-8111-111111111111",
      vendor_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      base_price: 25000,
    });
    const p2 = mockProduct({
      id: "22222222-2222-4222-8222-222222222222",
      vendor_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      source_type: "LHU_RETAIL",
      base_price: 8000,
      capacity_units: 1,
    });

    const groups = groupCartByVendor([
      { product: p1, qty: 1 },
      { product: p2, qty: 1 },
    ]);
    const totals = computeCartTotals(
      [
        { product: p1, qty: 1 },
        { product: p2, qty: 1 },
      ],
      5000
    );

    expect(groups).toHaveLength(2);
    expect(totals.shippingFeeVnd).toBe(6000);
    expect(totals.discountVnd).toBe(5000);
    expect(totals.finalTotalVnd).toBe(34000);
    expect(formatVnd(34000)).toBe("34.000đ");
  });
});
