"use client";

import type { BudgetFilterTier, Product } from "@lhu-mini-mart/shared-types";
import {
  BowlFood,
  Fire,
  MagnifyingGlass,
  PencilRuler,
  Sparkle,
  Storefront,
  Wallet,
  X,
} from "@phosphor-icons/react";
import { Command } from "cmdk";
import { useEffect } from "react";
import { openAiAssistant } from "@/components/app-shell";
import { formatVnd } from "@/features/cart/cart-logic";

interface CommandSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onSelectBudget: (tier: BudgetFilterTier) => void;
  onActivateExamMode: () => void;
}

export function CommandSearchDialog({
  open,
  onOpenChange,
  products,
  onSelectProduct,
  onSelectBudget,
  onActivateExamMode,
}: CommandSearchDialogProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    const onCustomOpen = () => onOpenChange(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("lhu:open-search", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("lhu:open-search", onCustomOpen);
    };
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#141413]/55 px-3 pt-16 backdrop-blur-xs sm:pt-24"
      onClick={() => onOpenChange(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Tìm nhanh sản phẩm LHU Mini Mart"
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#E6E2D8] bg-[#FAF9F6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Tìm nhanh LHU Mini Mart" className="flex flex-col">
          <div className="flex items-center gap-2.5 border-b border-[#E6E2D8] bg-white px-4 py-3">
            <MagnifyingGlass size={18} weight="bold" className="shrink-0 text-[#FF5A1F]" />
            <Command.Input
              autoFocus
              placeholder="Tìm cơm sườn, trà đào, bút bi, bánh tráng..."
              className="w-full bg-transparent text-sm font-medium text-[#141413] placeholder:text-[#8C8982] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Đóng tìm kiếm"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#575550] hover:bg-[#F3F1EC]"
            >
              <X size={16} weight="bold" />
            </button>
          </div>

          <Command.List className="max-h-[60vh] overflow-y-auto p-2.5">
            <Command.Empty className="py-10 text-center text-sm text-[#575550]">
              Không thấy món phù hợp. Thử gõ tên ngắn hơn hoặc hỏi Trợ lý AI nhé!
            </Command.Empty>

            <Command.Group
              heading="Lối tắt sinh viên"
              className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#8C8982]"
            >
              <Command.Item
                value="phòng thi bút bi giấy thi học tập"
                onSelect={() => {
                  onActivateExamMode();
                  onOpenChange(false);
                }}
                className="mt-1 flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-[#141413] aria-selected:bg-[#EFF4FF] aria-selected:text-[#1D4ED8]"
              >
                <span className="flex items-center gap-2.5">
                  <PencilRuler size={18} weight="duotone" className="text-[#2563EB]" />
                  Cứu nguy phòng thi (Bút, Giấy, Nước)
                </span>
                <span className="text-xs font-bold text-[#2563EB]">Kho LHU</span>
              </Command.Item>

              <Command.Item
                value="dưới 20k tiết kiệm rẻ"
                onSelect={() => {
                  onSelectBudget("UNDER_20K");
                  onOpenChange(false);
                }}
                className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-[#141413] aria-selected:bg-[#FFF1EB] aria-selected:text-[#C93F0C]"
              >
                <span className="flex items-center gap-2.5">
                  <Wallet size={18} weight="duotone" className="text-[#FF5A1F]" />
                  Lọc món dưới 20.000đ
                </span>
              </Command.Item>

              <Command.Item
                value="cứu đói cuối tháng ăn no rẻ"
                onSelect={() => {
                  onSelectBudget("END_OF_MONTH");
                  onOpenChange(false);
                }}
                className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-[#141413] aria-selected:bg-[#FFF1EB] aria-selected:text-[#C93F0C]"
              >
                <span className="flex items-center gap-2.5">
                  <Fire size={18} weight="duotone" className="text-[#FF5A1F]" />
                  Cứu đói cuối tháng (≤ 25k)
                </span>
              </Command.Item>

              <Command.Item
                value="hỏi trợ lý ai gợi ý combo"
                onSelect={() => {
                  onOpenChange(false);
                  openAiAssistant();
                }}
                className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-[#141413] aria-selected:bg-[#FFF1EB] aria-selected:text-[#C93F0C]"
              >
                <span className="flex items-center gap-2.5">
                  <Sparkle size={18} weight="fill" className="text-[#FF5A1F]" />
                  Hỏi Trợ lý AI chọn combo theo túi tiền
                </span>
              </Command.Item>
            </Command.Group>

            <Command.Separator className="my-2 h-px bg-[#E6E2D8]" />

            <Command.Group
              heading="Sản phẩm & Món ăn"
              className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#8C8982]"
            >
              {products.map((product) => {
                const isPartner = product.source_type === "PARTNER_FOOD";
                return (
                  <Command.Item
                    key={product.id}
                    value={`${product.name} ${product.description ?? ""} ${(product.tags ?? []).join(" ")}`}
                    onSelect={() => {
                      onSelectProduct(product);
                      onOpenChange(false);
                    }}
                    className="mt-1 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm transition aria-selected:bg-white aria-selected:shadow-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          isPartner
                            ? "bg-[#FFF1EB] text-[#FF5A1F]"
                            : "bg-[#EFF4FF] text-[#2563EB]"
                        }`}
                      >
                        {isPartner ? (
                          <BowlFood size={17} weight="duotone" />
                        ) : (
                          <Storefront size={17} weight="duotone" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#141413]">{product.name}</p>
                        <p className="truncate text-[11px] text-[#575550]">
                          {isPartner ? "Quán đối tác · 0% đội giá" : "Kho LHU · Có sẵn"}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-code shrink-0 text-xs font-bold text-[#141413]">
                      {formatVnd(product.base_price)}
                    </span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
