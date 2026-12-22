"use client";

import type { Campus } from "@lhu-mini-mart/shared-types";
import { AlertTriangle, CheckCircle2, Lock, RefreshCw, X } from "lucide-react";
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
import { triggerHaptic } from "@/lib/haptics";

export function formatCampusShortLabel(campus: Campus | null | undefined): string {
  if (!campus) return "Chọn cơ sở LHU";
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

export function getCampusStatusLabel(status: Campus["status"]): string {
  if (status === "LOCKED") return "Tạm khóa";
  if (status === "COMING_SOON") return "Tạm khóa · Sắp mở";
  return "Đang mở";
}

interface CampusPickerContextValue {
  campuses: Campus[];
  loading: boolean;
  loadError: boolean;
  selectedCampusId: string | null;
  selectedCampus: Campus | null;
  isSelectedCampusLocked: boolean;
  selectCampus: (campusId: string) => void;
  pickerOpen: boolean;
  openPicker: () => void;
  setPickerOpen: (open: boolean) => void;
  hydrateCampuses: (list: Campus[]) => void;
  refreshCampuses: () => Promise<void>;
}

const CampusPickerContext = createContext<CampusPickerContextValue | null>(null);

export function CampusPickerProvider({ children }: { children: ReactNode }) {
  const api = useApiClient();
  const { selectedCampusId, setSelectedCampusId } = useCart();
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const refreshCampuses = useCallback(async () => {
    try {
      const list = await api.listCampuses();
      setCampuses(list);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void refreshCampuses();
  }, [refreshCampuses]);

  useEffect(() => {
    const onFocus = () => void refreshCampuses();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshCampuses();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshCampuses]);

  // Chỉ tự chọn cơ sở ACTIVE đầu tiên nếu khách chưa từng chọn hoặc ID cũ không còn tồn tại trong DB
  useEffect(() => {
    if (campuses.length === 0) return;
    const existsInDb = Boolean(selectedCampusId && campuses.some((c) => c.id === selectedCampusId));
    if (!existsInDb) {
      const firstActive = campuses.find((c) => c.status === "ACTIVE") ?? null;
      if (firstActive) {
        setSelectedCampusId(firstActive.id);
      } else if (selectedCampusId) {
        setSelectedCampusId(null);
      }
    }
  }, [campuses, selectedCampusId, setSelectedCampusId]);

  const hydrateCampuses = useCallback((list: Campus[]) => {
    setCampuses(list);
    setLoading(false);
    setLoadError(false);
  }, []);

  const selectCampus = useCallback(
    (campusId: string) => {
      const target = campuses.find((c) => c.id === campusId);
      if (target && target.status !== "ACTIVE") {
        return;
      }
      setSelectedCampusId(campusId);
    },
    [campuses, setSelectedCampusId]
  );

  const openPicker = useCallback(() => {
    triggerHaptic("tap");
    setPickerOpen(true);
    void refreshCampuses();
  }, [refreshCampuses]);

  const selectedCampus = useMemo(
    () => (selectedCampusId ? campuses.find((c) => c.id === selectedCampusId) ?? null : null),
    [campuses, selectedCampusId]
  );

  const isSelectedCampusLocked = Boolean(selectedCampus && selectedCampus.status !== "ACTIVE");

  const value = useMemo<CampusPickerContextValue>(
    () => ({
      campuses,
      loading,
      loadError,
      selectedCampusId,
      selectedCampus,
      isSelectedCampusLocked,
      selectCampus,
      pickerOpen,
      openPicker,
      setPickerOpen,
      hydrateCampuses,
      refreshCampuses,
    }),
    [
      campuses,
      loading,
      loadError,
      selectedCampusId,
      selectedCampus,
      isSelectedCampusLocked,
      selectCampus,
      pickerOpen,
      openPicker,
      hydrateCampuses,
      refreshCampuses,
    ]
  );

  return (
    <CampusPickerContext.Provider value={value}>
      {children}

      {/* Vaul Bottom Sheet chọn 9 cơ sở Đại học Lạc Hồng (dữ liệu live từ PostgreSQL) */}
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

            {loadError && campuses.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-5 text-center">
                <p className="text-sm font-semibold text-[#111827]">
                  Không thể tải danh sách cơ sở từ máy chủ.
                </p>
                <button
                  type="button"
                  onClick={() => void refreshCampuses()}
                  className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0A4396] px-4 text-xs font-semibold text-white hover:bg-[#08357A]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Thử lại
                </button>
              </div>
            ) : loading && campuses.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-5 text-center text-xs text-[#64748B]">
                Đang tải danh sách cơ sở LHU...
              </div>
            ) : campuses.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-5 text-center text-xs text-[#64748B]">
                Chưa có cơ sở nào được mở nhận đơn.
              </div>
            ) : (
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
                        if (isLocked) return;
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
                          {getCampusStatusLabel(campus.status)}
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
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </CampusPickerContext.Provider>
  );
}

export function LockedCampusBanner() {
  const { selectedCampus, isSelectedCampusLocked, openPicker, campuses, selectCampus } =
    useCampusPicker();

  if (!isSelectedCampusLocked || !selectedCampus) {
    return null;
  }

  const firstActive = campuses.find((c) => c.status === "ACTIVE") ?? null;

  return (
    <div
      role="alert"
      className="border-b border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-900"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
        <p className="inline-flex items-center gap-1.5 font-medium">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            <strong>Cơ sở {selectedCampus.short_code}</strong> hiện đang{" "}
            <strong>{getCampusStatusLabel(selectedCampus.status)}</strong> nhận đơn mới. Vui lòng
            chuyển sang cơ sở khác để đặt hàng.
          </span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          {firstActive && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("success");
                selectCampus(firstActive.id);
              }}
              className="rounded-full bg-[#0A4396] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#08357A]"
            >
              Chuyển sang CS {firstActive.short_code}
            </button>
          )}
          <button
            type="button"
            onClick={openPicker}
            className="rounded-full border border-amber-300 bg-white px-3 py-1 text-[11px] font-semibold text-amber-900 transition hover:border-[#0A4396] hover:text-[#0A4396]"
          >
            Chọn cơ sở khác
          </button>
        </div>
      </div>
    </div>
  );
}

export function useCampusPicker(): CampusPickerContextValue {
  const ctx = useContext(CampusPickerContext);
  if (!ctx) {
    throw new Error("useCampusPicker must be used inside CampusPickerProvider");
  }
  return ctx;
}
