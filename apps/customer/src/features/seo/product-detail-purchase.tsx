"use client";

import type { Product } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import { Check, Minus, NotePencil, Plus, ShoppingBagOpen } from "@phosphor-icons/react";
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
  const { addItem } = useCart();
  const [qty, setQty] = useState(1);
  const [selectedChips, setSelectedChips] = useState<string[]>([]);
  const [customNote, setCustomNote] = useState("");

  useEffect(() => {
    trackViewItem(product);
  }, [product]);

  const chips = resolveDefaultQuickNotes(product.source_type, product.quick_notes);
  const totalVnd = product.base_price * qty;

  function handleAdd() {
    const note = buildCombinedNote(selectedChips, customNote);
    addItem(product, qty, note || undefined);
    trackAddToCart(product, qty);
    triggerHaptic("success");
    toast.success(`Đã thêm ${qty} × ${product.name} vào giỏ!`, {
      description: note ? `Ghi chú: ${note}` : undefined,
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#D8E2EE] bg-white p-4">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#16213E]">
          <NotePencil size={16} weight="duotone" className="text-[#D85A2A]" />
          <span>Ghi chú 1 chạm cho quán / kho</span>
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
                className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition active:scale-95 ${
                  active
                    ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5]"
                    : "border-[#D8E2EE] bg-[#FAF9F5] text-[#16213E] hover:border-[#16213E]"
                }`}
              >
                {active && <Check size={12} weight="bold" className="text-[#F8B08E]" />}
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
          className="mt-3 w-full rounded-xl border border-[#D8E2EE] bg-[#FAF9F5] px-3 py-2 text-xs text-[#16213E] placeholder:text-[#8492A6] focus:border-[#D85A2A] focus:bg-white focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-3">
        <div className="flex h-12 items-center gap-1 rounded-2xl border border-[#D8E2EE] bg-white px-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setQty((prev) => Math.max(1, prev - 1));
            }}
            aria-label="Giảm số lượng"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#16213E] hover:bg-[#EDF3FA]"
          >
            <Minus size={15} weight="bold" />
          </button>
          <span className="font-mono-code min-w-[24px] text-center text-sm font-extrabold text-[#16213E]">
            <NumberFlow value={qty} />
          </span>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setQty((prev) => Math.min(20, prev + 1));
            }}
            aria-label="Tăng số lượng"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#16213E] hover:bg-[#EDF3FA]"
          >
            <Plus size={15} weight="bold" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="touch-target flex h-12 flex-1 items-center justify-between rounded-2xl bg-[#D85A2A] px-4 text-sm font-extrabold text-white shadow-md transition hover:bg-[#BF481C] active:scale-[0.98]"
        >
          <span className="inline-flex items-center gap-1.5">
            <ShoppingBagOpen size={18} weight="bold" />
            Thêm vào giỏ
          </span>
          <span className="font-mono-code">
            <VndFlow value={totalVnd} />
          </span>
        </button>
      </div>
    </div>
  );
}
