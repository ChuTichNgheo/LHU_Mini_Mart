"use client";

import type { Product } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import { Check, Minus, PencilLine, Plus, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { VndFlow } from "@/components/vnd-flow";
import { useCart } from "@/features/cart/cart-context";
import {
  buildCombinedNote,
  resolveDefaultQuickNotes,
  toggleQuickNote,
} from "@/features/products/quick-notes";
import { trackAddToCart, trackViewItem } from "@/lib/analytics";
import { triggerHaptic } from "@/lib/haptics";

interface ProductDetailPurchaseProps {
  product: Product;
}

export function ProductDetailPurchase({ product }: ProductDetailPurchaseProps) {
  const { addItem, openCart } = useCart();
  const [qty, setQty] = useState(1);
  const [selectedChips, setSelectedChips] = useState<string[]>([]);
  const [customNote, setCustomNote] = useState("");

  useEffect(() => {
    trackViewItem(product);
  }, [product]);

  const isOutOfStock = !product.is_active;
  const chips = resolveDefaultQuickNotes(product.source_type, product.quick_notes);
  const totalVnd = product.base_price * qty;

  function handleAdd() {
    if (isOutOfStock) return;
    const note = buildCombinedNote(selectedChips, customNote);
    addItem(product, qty, note || undefined);
    trackAddToCart(product, qty);
    triggerHaptic("success");
    toast.success(`Đã thêm ${qty} × ${product.name} vào giỏ!`, {
      description: note ? `Ghi chú: ${note}` : undefined,
      action: { label: "Xem giỏ", onClick: () => openCart() },
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
          <PencilLine className="h-4 w-4 text-[#0A4396]" strokeWidth={1.85} />
          <span>Ghi chú nhanh cho quán / kho</span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-2">
          {chips.map((chip) => {
            const active = selectedChips.includes(chip);
            return (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  triggerHaptic("tap");
                  setSelectedChips((prev) => toggleQuickNote(prev, chip));
                }}
                className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium transition active:scale-95 ${
                  active
                    ? "border-[#0A4396] bg-[#EBF3FF] font-semibold text-[#0A4396]"
                    : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#0A4396]"
                }`}
              >
                {active && <Check className="h-3.5 w-3.5" strokeWidth={2.2} />}
                {chip}
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
          maxLength={140}
          placeholder="Ghi chú riêng (VD: ít cay, giao trước 12h)..."
          aria-label="Ghi chú riêng cho sản phẩm"
          className="mt-3 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-3">
        <div className="flex h-12 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-1.5">
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => {
              triggerHaptic("tap");
              setQty((prev) => Math.max(1, prev - 1));
            }}
            aria-label="Giảm số lượng"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#111827] hover:bg-white disabled:opacity-40"
          >
            <Minus className="h-4 w-4" strokeWidth={2} />
          </button>
          <span className="tabular-nums min-w-[24px] text-center text-sm font-bold text-[#111827]">
            <NumberFlow value={qty} />
          </span>
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => {
              triggerHaptic("tap");
              setQty((prev) => Math.min(20, prev + 1));
            }}
            aria-label="Tăng số lượng"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#111827] hover:bg-white disabled:opacity-40"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <button
          type="button"
          disabled={isOutOfStock}
          onClick={handleAdd}
          className="touch-target flex h-12 flex-1 items-center justify-between rounded-xl bg-[#0A4396] px-4 text-sm font-semibold text-white transition hover:bg-[#08357A] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#94A3B8]"
        >
          <span className="inline-flex items-center gap-1.5">
            <ShoppingBag className="h-4 w-4" strokeWidth={2} />
            {isOutOfStock ? "Tạm hết hàng" : "Thêm vào giỏ"}
          </span>
          <span className="tabular-nums font-bold">
            <VndFlow value={totalVnd} />
          </span>
        </button>
      </div>
    </div>
  );
}
