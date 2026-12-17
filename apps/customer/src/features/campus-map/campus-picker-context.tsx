"use client";

import type { Campus } from "@lhu-mini-mart/shared-types";
import { CheckCircle, LockKey, X } from "@phosphor-icons/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Drawer } from "vaul";
import { useApiClient } from "@/components/api-provider";
import { useCart } from "@/features/cart/cart-context";
import { FALLBACK_CAMPUSES } from "@/features/products/fallback-catalog-data";
import { triggerHaptic } from "@/lib/haptics";

export function formatCampusShortLabel(campus: Campus | null | undefined): string {
  if (!campus) return "Chọn cơ sở nhận hàng";
  const cleaned = campus.name
    .replace(/^Cơ sở\s+\w+\s*/i, "")
    .replace(/^\((.+)\)$/, "$1")
    .trim();
  if (!cleaned || cleaned.toLowerCase() === campus.name.toLowerCase()) {
    return campus.name;
  }
  return `Cơ sở ${campus.short_code} · ${cleaned}`;
}

interface CampusPickerContextValue {
  campuses: Campus[];
  selectedCampusId: string | null;
  selectedCampus: Campus | null;
  selectCampus: (campusId: string) => void;
  pickerOpen: boolean;
  openPicker: () => void;
  setPickerOpen: (open: boolean) => void;
  hydrateCampuses: (list: Campus[]) => void;
}

const CampusPickerContext = createContext<CampusPickerContextValue | null>(null);

export function CampusPickerProvider({ children }: { children: ReactNode }) {
  const api = useApiClient();
  const { selectedCampusId, setSelectedCampusId } = useCart();
  const [campuses, setCampuses] = useState<Campus[]>(FALLBACK_CAMPUSES);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadCampuses() {
      try {
        const list = await api.listCampuses();
        if (!active || list.length === 0) return;
        setCampuses(list);
      } catch {
        // Giữ danh sách cơ sở dự phòng LHU khi chưa kết nối API
      }
    }
    void loadCampuses();
    return () => {
      active = false;
    };
  }, [api]);

  useEffect(() => {
    if (!selectedCampusId && campuses.length > 0) {
      const firstActive = campuses.find((c) => c.status === "ACTIVE") ?? campuses[0];
      if (firstActive) {
        setSelectedCampusId(firstActive.id);
      }
    }
  }, [campuses, selectedCampusId, setSelectedCampusId]);

  const hydrateCampuses = useCallback((list: Campus[]) => {
    if (list.length > 0) {
      setCampuses(list);
    }
  }, []);

  const selectCampus = useCallback(
    (campusId: string) => {
      setSelectedCampusId(campusId);
    },
    [setSelectedCampusId]
  );

  const openPicker = useCallback(() => {
    triggerHaptic("tap");
    setPickerOpen(true);
  }, []);

  const selectedCampus = useMemo(
    () => campuses.find((c) => c.id === selectedCampusId) ?? campuses[0] ?? null,
    [campuses, selectedCampusId]
  );

  const value = useMemo<CampusPickerContextValue>(
    () => ({
      campuses,
      selectedCampusId,
      selectedCampus,
      selectCampus,
      pickerOpen,
      openPicker,
      setPickerOpen,
      hydrateCampuses,
    }),
    [
      campuses,
      selectedCampusId,
      selectedCampus,
      selectCampus,
      pickerOpen,
      openPicker,
      hydrateCampuses,
    ]
  );

  return (
    <CampusPickerContext.Provider value={value}>
      {children}

      {/* Vaul Bottom Sheet chọn 9 cơ sở Đại học Lạc Hồng dùng chung toàn app */}
      <Drawer.Root open={pickerOpen} onOpenChange={setPickerOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-[#16213E]/50 backdrop-blur-xs" />
          <Drawer.Content
            aria-describedby="campus-picker-desc"
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-lg rounded-t-[28px] border-t border-[#E6DFD3] bg-[#FAF9F5] px-5 pb-7 pt-3 shadow-2xl focus:outline-none"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[#CFC9BC]" />
            <div className="flex items-center justify-between gap-3">
              <div>
                <Drawer.Title className="font-display text-base font-extrabold text-[#16213E]">
                  Chọn trạm nhận hàng LHU
                </Drawer.Title>
                <p id="campus-picker-desc" className="mt-0.5 text-xs text-[#52607A]">
                  Nhận gọn tại trạm cổng chính (Ngăn A–F) theo khung giờ đợt giao.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Đóng chọn cơ sở"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFEAE0] text-[#52607A] transition hover:text-[#16213E]"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            <div className="mt-4 grid max-h-[60dvh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {campuses.map((campus) => {
                const isLocked = campus.status !== "ACTIVE";
                const isSelected = selectedCampus?.id === campus.id;
                return (
                  <button
                    key={campus.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      triggerHaptic("success");
                      selectCampus(campus.id);
                      setPickerOpen(false);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left transition ${
                      isLocked
                        ? "cursor-not-allowed border-[#EFEAE0] bg-[#EFEAE0]/60 text-[#8492A6]"
                        : isSelected
                          ? "border-[#D85A2A] bg-[#FFF1EB] text-[#16213E] shadow-2xs"
                          : "border-[#E6DFD3] bg-white text-[#16213E] hover:border-[#16213E]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-display text-sm font-extrabold">
                        Cơ sở {campus.short_code}
                      </p>
                      <p className="truncate text-[11px] text-[#52607A]">{campus.name}</p>
                    </div>
                    {isLocked ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6DFD3]/80 px-2 py-0.5 text-[10px] font-bold text-[#52607A]">
                        <LockKey size={11} weight="fill" />
                        Sắp mở
                      </span>
                    ) : isSelected ? (
                      <CheckCircle size={20} weight="fill" className="shrink-0 text-[#D85A2A]" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </CampusPickerContext.Provider>
  );
}

export function useCampusPicker(): CampusPickerContextValue {
  const ctx = useContext(CampusPickerContext);
  if (!ctx) {
    throw new Error("useCampusPicker must be used inside CampusPickerProvider");
  }
  return ctx;
}
