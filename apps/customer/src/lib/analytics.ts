import type { Product } from "@lhu-mini-mart/shared-types";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackViewItem(product: Product) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", "view_item", {
    currency: "VND",
    value: product.base_price,
    items: [
      {
        item_id: product.id,
        item_name: product.name,
        price: product.base_price,
        item_category: product.source_type,
      },
    ],
  });
}

export function trackAddToCart(product: Product, qty = 1) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", "add_to_cart", {
    currency: "VND",
    value: product.base_price * qty,
    items: [
      {
        item_id: product.id,
        item_name: product.name,
        price: product.base_price,
        quantity: qty,
        item_category: product.source_type,
      },
    ],
  });
}
