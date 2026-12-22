"use client";

import type { Campus } from "@lhu-mini-mart/shared-types";
import { CheckCircle2, Lock, X } from "lucide-react";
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
  if (!campus) return "Cơ sở 3 · Bửu Long";
  const cleaned = campus.name
    .replace(/^Cơ sở\s+\w+\s*/i, "")
    .replace(/^\((.+)\)$/, "$1")
    .replace(/^Khu\s+/i, "")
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

      {/* Vaul Bottom Sheet chọn 9 cơ sở Đại học Lạc Hồng */}
      <Drawer.Root open={pickerOpen} onOpenChange={setPickerOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-[#111827]/45 backdrop-blur-xs" />
          <Drawer.Content
            aria-describedby="campus-picker-desc"
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-lg rounded-t-3xl border-t border-[#E5E7EB] bg-white px-5 pb-7 pt-3 shadow-2xl focus:outline-none"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[#E2E8F0]" />
            <div className="flex items-center justify-between gap-3">
              <div>
                <Drawer.Title className="text-base font-bold text-[#111827]">
                  Chọn cơ sở nhận hàng LHU
                </Drawer.Title>
                <p id="campus-picker-desc" className="mt-0.5 text-xs text-[#64748B]">
                  Nhận hàng tại Trạm Ngăn A–F theo khung giờ đợt giao.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Đóng chọn cơ sở"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F7FA] text-[#64748B] transition hover:text-[#111827]"
              >
                <X className="h-4 w-4" strokeWidth={2} />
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
                        ? "cursor-not-allowed border-[#E5E7EB] bg-[#F5F7FA] text-[#94A3B8]"
                        : isSelected
                          ? "border-[#0A4396] bg-[#EBF3FF] text-[#111827]"
                          : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#0A4396]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold">Cơ sở {campus.short_code}</p>
                      <p className="truncate text-xs text-[#64748B]">{campus.name}</p>
                    </div>
                    {isLocked ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E5E7EB] px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                        <Lock className="h-3 w-3" strokeWidth={2} />
                        Sắp mở
                      </span>
                    ) : isSelected ? (
                      <CheckCircle2
                        className="h-5 w-5 shrink-0 text-[#0A4396]"
                        strokeWidth={2}
                      />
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
