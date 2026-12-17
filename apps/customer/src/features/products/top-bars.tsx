"use client";

import {
  CaretDown,
  MagnifyingGlass,
  MapPin,
  Sparkle,
  X,
} from "@phosphor-icons/react";
import { openAiAssistant, openCommandSearch } from "@/components/app-shell";
import {
  formatCampusShortLabel,
  useCampusPicker,
} from "@/features/campus-map/campus-picker-context";

interface TopBarsProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

export function TopBars({ searchQuery, onSearchChange }: TopBarsProps) {
  const { selectedCampus, openPicker } = useCampusPicker();
  const campusLabel = formatCampusShortLabel(selectedCampus);

  return (
    <section aria-label="Chọn cơ sở và tìm kiếm nhanh">
      <div className="grid gap-2.5 md:grid-cols-12">
        {/* 1. Thanh chọn cơ sở trên Desktop (Mobile đã gộp thẳng lên Header) */}
        <div className="hidden md:col-span-5 md:block">
          <button
            type="button"
            onClick={openPicker}
            aria-label="Chọn cơ sở Đại học Lạc Hồng nhận hàng"
            className="clay-surface flex h-11 w-full items-center justify-between gap-2 rounded-2xl border border-[#E6DFD3] bg-white px-3.5 text-left transition hover:border-[#16213E]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFF1EB] text-[#D85A2A]">
                <MapPin size={17} weight="fill" aria-hidden="true" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="font-mono-code block text-[10px] font-bold uppercase tracking-wider text-[#52607A]">
                  TRẠM NHẬN HÀNG LHU
                </span>
                <span className="flex items-center gap-1 text-[13px] font-extrabold text-[#16213E]">
                  <span className="truncate">{campusLabel}</span>
                  <CaretDown size={13} weight="bold" className="shrink-0 text-[#52607A]" />
                </span>
              </span>
            </span>
          </button>
        </div>

        {/* 2. Thanh Tìm kiếm trực tiếp + nút Ctrl+K & Hỏi AI */}
        <div className="relative flex items-center md:col-span-7">
          <MagnifyingGlass
            size={16}
            weight="bold"
            className="pointer-events-none absolute left-3.5 text-[#52607A]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm cơm tấm, bánh mì, trà đào..."
            aria-label="Tìm món ăn, nước uống hoặc đồ dùng học tập"
            className="clay-surface h-[42px] w-full rounded-2xl border border-[#E6DFD3] bg-white pl-9 pr-[96px] text-[13px] text-[#16213E] placeholder:text-[#8492A6] focus:border-[#D85A2A] focus:bg-white focus:outline-none md:h-11 md:pl-10 md:pr-36 md:text-sm"
          />
          <div className="absolute right-1.5 flex items-center gap-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="flex h-7 w-7 items-center justify-center rounded-xl text-[#8492A6] hover:bg-[#EFEAE0] hover:text-[#16213E]"
              >
                <X size={14} weight="bold" />
              </button>
            )}
            <button
              type="button"
              onClick={openCommandSearch}
              className="hidden h-8 items-center rounded-xl border border-[#E6DFD3] bg-[#FAF8F4] px-2 text-[11px] font-bold text-[#52607A] hover:border-[#16213E] hover:text-[#16213E] md:inline-flex"
              title="Mở bảng tìm nhanh (Ctrl+K)"
            >
              ⌘K
            </button>
            <button
              type="button"
              onClick={openAiAssistant}
              className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#FFF1EB] px-2.5 text-xs font-extrabold text-[#B84217] transition hover:bg-[#D85A2A] hover:text-white active:scale-95"
            >
              <Sparkle size={13} weight="fill" aria-hidden="true" />
              <span>Hỏi AI</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
