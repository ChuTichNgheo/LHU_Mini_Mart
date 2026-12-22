"use client";

import type { Category, Product } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import { Check, Minus, PencilLine, Plus, ShoppingBag, Star, X } from "lucide-react";
import useEmblaCarousel from "embla-carousel-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Drawer } from "vaul";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { VndFlow } from "@/components/vnd-flow";
import { useFeatureFlags } from "@/features/config/feature-flags-context";
import {
  resolveProductGalleryImages,
  SafeProductImage,
} from "@/features/products/product-image";
import {
  buildCombinedNote,
  resolveDefaultQuickNotes,
  toggleQuickNote,
} from "@/features/products/quick-notes";
import { triggerHaptic } from "@/lib/haptics";

interface ProductQuickSheetProps {
  product: Product | null;
  category?: Category;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmAdd: (product: Product, qty: number, note: string) => void;
}

export function ProductQuickSheet({
  product,
  category,
  open,
  onOpenChange,
  onConfirmAdd,
}: ProductQuickSheetProps) {
  const { flags } = useFeatureFlags();
  const [qty, setQty] = useState(1);
  const [selectedChips, setSelectedChips] = useState<string[]>([]);
  const [customNote, setCustomNote] = useState("");
  const [emblaRef] = useEmblaCarousel({ align: "center" });

  useEffect(() => {
    if (open && product) {
      setQty(1);
      setSelectedChips([]);
      setCustomNote("");
    }
  }, [open, product]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    return resolveProductGalleryImages(product);
  }, [product]);

  if (!product) return null;

  const isPartnerFood = product.source_type === "PARTNER_FOOD";
  const isOutOfStock = !product.is_active;
  const visual = resolveCategoryVisual(category?.slug ?? product.name);
  const PlaceholderIcon = visual.icon;
  const quickNoteChips = resolveDefaultQuickNotes(product.source_type, product.quick_notes);
  const totalVnd = product.base_price * qty;

  function handleConfirm() {
    if (!product || isOutOfStock) return;
    const combinedNote = buildCombinedNote(selectedChips, customNote);
    triggerHaptic("success");
    onConfirmAdd(product, qty, combinedNote);
    onOpenChange(false);
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[#111827]/45 backdrop-blur-xs" />
        <Drawer.Content
          aria-describedby="quick-sheet-desc"
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-[#E5E7EB] bg-white shadow-2xl focus:outline-none"
        >
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[#E2E8F0]" />

          <div className="flex items-center justify-between px-5 pb-2 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF3FF] px-3 py-1 text-[11px] font-semibold text-[#0A4396]">
              {isPartnerFood ? "Quán đối tác · Giá gốc 0% đội giá" : "Kho LHU · Có sẵn"}
            </span>

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Đóng chi tiết sản phẩm"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7FA] text-[#64748B] hover:text-[#111827]"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-6 pt-1">
            {/* Gallery */}
            <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA]" ref={emblaRef}>
              <div className="flex">
                {galleryImages.length > 0 ? (
                  galleryImages.map((src, index) => (
                    <div key={src} className="min-w-full">
                      <SafeProductImage
                        src={src}
                        alt={`${product.name} - ảnh ${index + 1}`}
                        categoryKey={category?.slug ?? product.name}
                        imgClassName="aspect-[16/10] w-full object-cover"
                        placeholderClassName="flex aspect-[16/10] min-w-full items-center justify-center bg-[#F5F7FA]"
                        iconClassName="h-14 w-14 text-[#94A3B8]"
                      />
                    </div>
                  ))
                ) : (
                  <div className="flex aspect-[16/10] min-w-full items-center justify-center bg-[#F5F7FA]">
                    <PlaceholderIcon
                      className="h-14 w-14 text-[#94A3B8]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Title & Description */}
            <div>
              <div className="flex items-start justify-between gap-3">
                <Drawer.Title className="text-lg font-bold leading-snug text-[#111827]">
                  {product.name}
                </Drawer.Title>
                <Link
                  href={`/san-pham/${product.slug ?? product.id}`}
                  onClick={() => onOpenChange(false)}
                  className="shrink-0 text-xs font-semibold text-[#0A4396] hover:underline"
                >
                  Chi tiết
                </Link>
              </div>
              <p id="quick-sheet-desc" className="mt-1 text-sm leading-relaxed text-[#64748B]">
                {product.description ?? "Món chọn lọc dành riêng cho sinh viên & giảng viên LHU."}
              </p>

              {flags.enable_reviews && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-medium text-[#64748B]">
                  <span className="tabular-nums inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F5F7FA] px-2.5 py-1 text-[#111827]">
                    <Star className="h-3.5 w-3.5 fill-[#FFD600] text-[#FFD600]" />
                    {(product.rating_avg ?? 4.9).toFixed(1)}
                    <span className="text-[#64748B]">({product.review_count ?? 48})</span>
                  </span>
                </div>
              )}
            </div>

            {/* Quick Notes */}
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
                <PencilLine className="h-4 w-4 text-[#0A4396]" strokeWidth={1.8} />
                <span>Ghi chú nhanh cho quán / kho</span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                {quickNoteChips.map((chip) => {
                  const selected = selectedChips.includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        triggerHaptic("tap");
                        setSelectedChips((prev) => toggleQuickNote(prev, chip));
                      }}
                      className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium transition active:scale-95 ${
                        selected
                          ? "border-[#0A4396] bg-[#EBF3FF] font-semibold text-[#0A4396]"
                          : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#0A4396]"
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" strokeWidth={2.2} />}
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
                placeholder="Ghi chú thêm nếu cần (VD: ít cay, giao trước 12h)..."
                aria-label="Ghi chú riêng cho sản phẩm"
                className="mt-3 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
              />
            </div>
          </div>

          {/* Sticky Bottom CTA */}
          <div className="border-t border-[#E5E7EB] bg-white px-5 py-3.5">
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
                <span className="tabular-nums min-w-[26px] text-center text-sm font-bold text-[#111827]">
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
                onClick={handleConfirm}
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
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
