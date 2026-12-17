"use client";

import type { Category, Product } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import {
  BowlFood,
  Check,
  Fire,
  Minus,
  NotePencil,
  Plus,
  ShoppingBagOpen,
  Star,
  Storefront,
  X,
} from "@phosphor-icons/react";
import useEmblaCarousel from "embla-carousel-react";
import { useEffect, useMemo, useState } from "react";
import { Drawer } from "vaul";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { VndFlow } from "@/components/vnd-flow";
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
    const list: string[] = [];
    if (product.image_url) list.push(product.image_url);
    if (product.gallery_urls) {
      for (const url of product.gallery_urls) {
        if (url && !list.includes(url)) list.push(url);
      }
    }
    return list;
  }, [product]);

  if (!product) return null;

  const isPartnerFood = product.source_type === "PARTNER_FOOD";
  const visual = resolveCategoryVisual(category?.slug ?? product.name);
  const quickNoteChips = resolveDefaultQuickNotes(product.source_type, product.quick_notes);
  const totalVnd = product.base_price * qty;

  function handleConfirm() {
    if (!product) return;
    const combinedNote = buildCombinedNote(selectedChips, customNote);
    triggerHaptic("success");
    onConfirmAdd(product, qty, combinedNote);
    onOpenChange(false);
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[#16213E]/50 backdrop-blur-xs" />
        <Drawer.Content
          aria-describedby="quick-sheet-desc"
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-[28px] border-t border-[#E6DFD3] bg-[#F5F1E9] shadow-2xl focus:outline-none"
        >
          {/* Thanh kéo Vaul */}
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[#CFC9BC]" />

          <div className="flex items-center justify-between px-5 pb-2 pt-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold ${
                isPartnerFood
                  ? "border-[#FCD5C5] bg-[#FFF1EB] text-[#C93F0C]"
                  : "border-[#C7D7FE] bg-[#EFF4FF] text-[#1D4ED8]"
              }`}
            >
              {isPartnerFood ? (
                <>
                  <BowlFood size={14} weight="fill" className="text-[#FF5A1F]" />
                  Quán đối tác · Giá gốc 0% đội giá
                </>
              ) : (
                <>
                  <Storefront size={14} weight="duotone" className="text-[#2563EB]" />
                  Kho bán lẻ LHU · Có sẵn
                </>
              )}
            </span>

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Đóng chi tiết sản phẩm"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F3F1EC] text-[#575550] hover:bg-[#E6E2D8]"
            >
              <X size={17} weight="bold" />
            </button>
          </div>

          {/* Nội dung cuộn được */}
          <div className="flex-1 space-y-5 overflow-y-auto px-5 pb-6 pt-1">
            {/* Embla Gallery */}
            <div className="overflow-hidden rounded-3xl border border-[#E6E2D8]" ref={emblaRef}>
              <div className="flex">
                {galleryImages.length > 0 ? (
                  galleryImages.map((src, index) => (
                    <div key={src} className="min-w-full">
                      <img
                        src={src}
                        alt={`${product.name} - ảnh ${index + 1}`}
                        className="aspect-[16/10] w-full object-cover"
                      />
                    </div>
                  ))
                ) : (
                  <div className="flex aspect-[16/9] min-w-full items-center justify-center bg-[#FAF9F5] p-3">
                    <img
                      src={visual.clayImage}
                      alt={product.name}
                      className="h-full max-h-52 w-auto object-contain"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Tiêu đề & Chỉ số tin cậy */}
            <div>
              <Drawer.Title className="font-display text-xl font-extrabold leading-snug text-[#141413]">
                {product.name}
              </Drawer.Title>
              <p id="quick-sheet-desc" className="mt-1.5 text-sm leading-relaxed text-[#575550]">
                {product.description ?? "Món chọn lọc dành riêng cho sinh viên & giảng viên LHU."}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#575550]">
                <span className="font-mono-code inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[#141413] shadow-2xs ring-1 ring-[#E6E2D8]">
                  <Star size={13} weight="fill" className="text-[#F59E0B]" />
                  {(product.rating_avg ?? 4.9).toFixed(1)}
                  <span className="font-sans text-[#8C8982]">
                    ({product.review_count ?? 48} đánh giá)
                  </span>
                </span>
                {(product.sold_today ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF1EB] px-2.5 py-1 text-[#C93F0C]">
                    <Fire size={13} weight="fill" />
                    Đã đặt {product.sold_today} phần hôm nay
                  </span>
                )}
              </div>
            </div>

            {/* Chip ghi chú 1 chạm */}
            <div className="rounded-2xl border border-[#E6E2D8] bg-white p-4">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#141413]">
                <NotePencil size={16} weight="duotone" className="text-[#FF5A1F]" />
                <span>Ghi chú 1 chạm cho quán / kho</span>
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
                      className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition active:scale-95 ${
                        selected
                          ? "border-[#141413] bg-[#141413] text-[#FAF9F6]"
                          : "border-[#E6E2D8] bg-[#FAF9F6] text-[#141413] hover:border-[#141413]"
                      }`}
                    >
                      {selected && <Check size={13} weight="bold" className="text-[#FF8A5B]" />}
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
                className="mt-3 w-full rounded-xl border border-[#E6E2D8] bg-[#FAF9F6] px-3 py-2.5 text-xs text-[#141413] placeholder:text-[#8C8982] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Thanh CTA cố định đáy sheet */}
          <div className="border-t border-[#E6E2D8] bg-white px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 items-center gap-1 rounded-2xl border border-[#E6E2D8] bg-[#FAF9F6] px-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("tap");
                    setQty((prev) => Math.max(1, prev - 1));
                  }}
                  aria-label="Giảm số lượng"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#141413] hover:bg-[#E6E2D8]"
                >
                  <Minus size={16} weight="bold" />
                </button>
                <span className="font-mono-code min-w-[26px] text-center text-sm font-extrabold text-[#141413]">
                  <NumberFlow value={qty} />
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("tap");
                    setQty((prev) => Math.min(20, prev + 1));
                  }}
                  aria-label="Tăng số lượng"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#141413] hover:bg-[#E6E2D8]"
                >
                  <Plus size={16} weight="bold" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleConfirm}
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
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
