import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { DEFAULT_DELIVERY_FEE_RULES } from "@lhu-mini-mart/lhu-delivery-engine";
import {
  DeliveryFeeRulesSchema,
  type AllocationSnapshot,
  type Campus,
  type DeliveryFeeRules,
  type DeliverySlot,
  type PickupStation,
  type Shipper,
} from "@lhu-mini-mart/shared-types";
import {
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  RefreshCw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { toast as sonnerToast } from "sonner";
import { useAdminOps } from "../../lib/admin-ops-context";
import { IS_SANDBOX_ALLOWED, useAuth } from "../../lib/auth-context";
import { formatVnd } from "../../lib/format";
import {
  SANDBOX_CAMPUSES,
  SANDBOX_SHIPPERS,
  SANDBOX_SLOTS,
  SANDBOX_SNAPSHOTS,
  SANDBOX_STATIONS,
} from "../../lib/sandbox-data";
import {
  formatCampusCardCode,
  formatShipperCampusSummary,
  toggleCampusSelection,
} from "../campus-map/map-logic";

interface ShipperRowState extends Shipper {
  readonly display_name: string;
}

interface AllocationConfigPageProps {
  readonly onOpenDeliveries?: () => void;
}

export function AllocationConfigPage({ onOpenDeliveries }: AllocationConfigPageProps = {}) {
  const { api, session } = useAuth();
  const { setCampuses: setGlobalCampuses } = useAdminOps();
  const isLive = Boolean(session && !session.isSandboxMode);
  const useSandboxData = Boolean(IS_SANDBOX_ALLOWED && session?.isSandboxMode);

  const [campuses, setCampuses] = useState<Campus[]>(() =>
    useSandboxData ? SANDBOX_CAMPUSES : []
  );
  const [stations, setStations] = useState<PickupStation[]>(() =>
    useSandboxData ? SANDBOX_STATIONS : []
  );
  const [slots, setSlots] = useState<DeliverySlot[]>(() =>
    useSandboxData ? SANDBOX_SLOTS : []
  );
  const [shippers, setShippers] = useState<ShipperRowState[]>(() =>
    useSandboxData ? SANDBOX_SHIPPERS : []
  );
  const [draftCampusesByShipper, setDraftCampusesByShipper] = useState<Record<string, string[]>>(
    () =>
      useSandboxData
        ? Object.fromEntries(SANDBOX_SHIPPERS.map((sh) => [sh.id, [...sh.campus_ids]]))
        : {}
  );
  const [savingShipperId, setSavingShipperId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(isLive);
  const [seedingCampuses, setSeedingCampuses] = useState(false);
  const [seedingAllocation, setSeedingAllocation] = useState(false);

  const [feeRules, setFeeRules] = useState<DeliveryFeeRules>({ ...DEFAULT_DELIVERY_FEE_RULES });
  const [selectedSlotId, setSelectedSlotId] = useState(() =>
    useSandboxData ? (SANDBOX_SLOTS[0]?.id ?? "") : ""
  );
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [snapshots, setSnapshots] = useState<AllocationSnapshot[]>(() =>
    useSandboxData ? SANDBOX_SNAPSHOTS : []
  );
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadLiveAllocation = useCallback(async () => {
    if (!isLive) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [campusesRes, stationsRes, slotsRes, shippersRes, snapshotsRes] = await Promise.all([
        api.listCampuses(),
        api.listStations(),
        api.listSlots(),
        api.listShippers(),
        api.listSnapshots(),
      ]);
      setCampuses(campusesRes);
      setGlobalCampuses(campusesRes);
      setStations(stationsRes);
      setSlots(slotsRes);
      if (slotsRes.length > 0) {
        setSelectedSlotId((prev) =>
          slotsRes.some((s) => s.id === prev) ? prev : slotsRes[0]!.id
        );
      }
      const hydratedShippers: ShipperRowState[] = shippersRes.map((sh, idx) => ({
        ...sh,
        display_name: `Shipper ${String(idx + 1).padStart(2, "0")}`,
      }));
      setShippers(hydratedShippers);
      setDraftCampusesByShipper(
        Object.fromEntries(hydratedShippers.map((sh) => [sh.id, [...sh.campus_ids]]))
      );
      setSnapshots(snapshotsRes);
    } catch (err) {
      sonnerToast.error(
        err instanceof Error ? err.message : "Không thể tải dữ liệu phân bổ từ API."
      );
    } finally {
      setLoading(false);
    }
  }, [api, isLive, setGlobalCampuses]);

  async function handleSeedDefaultCampuses() {
    if (!isLive) return;
    setSeedingCampuses(true);
    try {
      const seedRes = await api.seedDefaultCampuses();
      const campusesRes = await api.listCampuses();
      setCampuses(campusesRes);
      setGlobalCampuses(campusesRes);
      sonnerToast.success(
        seedRes.campuses_created > 0
          ? `Đã khởi tạo ${seedRes.campuses_created} cơ sở LHU mặc định (tổng ${seedRes.total_campuses} cơ sở).`
          : `Đã đồng bộ đủ ${seedRes.total_campuses} cơ sở LHU.`
      );
    } catch (err) {
      sonnerToast.error(
        err instanceof Error ? err.message : "Không thể khởi tạo 9 cơ sở LHU mặc định."
      );
    } finally {
      setSeedingCampuses(false);
    }
  }

  async function handleSeedDefaultAllocation() {
    if (!isLive) return;
    setSeedingAllocation(true);
    try {
      const seedRes = await api.seedDefaultAllocation();
      const [stationsRes, slotsRes] = await Promise.all([api.listStations(), api.listSlots()]);
      setStations(stationsRes);
      setSlots(slotsRes);
      if (slotsRes.length > 0) {
        setSelectedSlotId((prev) =>
          slotsRes.some((s) => s.id === prev) ? prev : slotsRes[0]!.id
        );
      }
      sonnerToast.success(
        `Đã đồng bộ ${seedRes.total_stations} trạm Ngăn A–F & ${seedRes.total_slots} đợt giao (tạo mới ${seedRes.stations_created} trạm, ${seedRes.slots_created} đợt).`
      );
    } catch (err) {
      sonnerToast.error(
        err instanceof Error ? err.message : "Không thể khởi tạo Trạm & Đợt giao mặc định."
      );
    } finally {
      setSeedingAllocation(false);
    }
  }

  useEffect(() => {
    void loadLiveAllocation();
  }, [loadLiveAllocation]);

  const activeCampusIds = useMemo(
    () => campuses.filter((c) => c.status === "ACTIVE").map((c) => c.id),
    [campuses]
  );

  const campusById = useMemo(
    () => new Map(campuses.map((c) => [c.id, c])),
    [campuses]
  );

  function handleToggleShipperCampus(shipperId: string, campusId: string) {
    setDraftCampusesByShipper((prev) => {
      const current = prev[shipperId] ?? [];
      return {
        ...prev,
        [shipperId]: toggleCampusSelection(current, campusId),
      };
    });
  }

  function handleSelectActiveForShipper(shipperId: string) {
    setDraftCampusesByShipper((prev) => ({
      ...prev,
      [shipperId]: [...activeCampusIds],
    }));
  }

  function handleClearShipperCampuses(shipperId: string) {
    setDraftCampusesByShipper((prev) => ({
      ...prev,
      [shipperId]: [],
    }));
  }

  async function handleSaveShipperCampuses(shipper: ShipperRowState) {
    const nextIds = draftCampusesByShipper[shipper.id] ?? [];
    setSavingShipperId(shipper.id);
    try {
      if (isLive) {
        const updated = await api.updateShipperCampuses(shipper.id, nextIds);
        setShippers((prev) =>
          prev.map((sh) =>
            sh.id === shipper.id ? { ...sh, campus_ids: updated.campus_ids } : sh
          )
        );
        setDraftCampusesByShipper((prev) => ({
          ...prev,
          [shipper.id]: [...updated.campus_ids],
        }));
      } else {
        setShippers((prev) =>
          prev.map((sh) => (sh.id === shipper.id ? { ...sh, campus_ids: [...nextIds] } : sh))
        );
      }
      sonnerToast.success(
        `Đã lưu tuyến cơ sở cho ${shipper.display_name.split("—")[0]?.trim() || shipper.display_name}: ${formatShipperCampusSummary(nextIds, campuses)}`
      );
    } catch (err) {
      sonnerToast.error(
        err instanceof Error ? err.message : "Không thể cập nhật cơ sở cho Shipper."
      );
    } finally {
      setSavingShipperId(null);
    }
  }

  async function handleLockSnapshot(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedSlotId) {
      setError("Chưa có đợt giao áp dụng. Vui lòng khởi tạo Trạm & Đợt giao mặc định trước.");
      return;
    }
    const parsed = DeliveryFeeRulesSchema.safeParse(feeRules);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Thông số biểu phí chưa hợp lệ.");
      return;
    }

    if (isLive) {
      try {
        const created = await api.lockAllocationSnapshot({
          slot_id: selectedSlotId,
          service_date: serviceDate,
          fee_rules: parsed.data,
        });
        setSnapshots((prev) => [created, ...prev]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Không thể khóa bản chụp đợt.");
        return;
      }
    } else {
      const campusRoutesJson: Record<string, unknown> = {};
      for (const c of campuses) {
        campusRoutesJson[c.id] = {
          short_code: c.short_code,
          status: c.status,
          shipper_ids: shippers
            .filter((sh) => (draftCampusesByShipper[sh.id] ?? sh.campus_ids).includes(c.id))
            .map((sh) => sh.id),
        };
      }
      const shipperAssignmentJson: Record<string, unknown> = {};
      for (const sh of shippers) {
        const assignedIds = draftCampusesByShipper[sh.id] ?? sh.campus_ids;
        shipperAssignmentJson[sh.display_name.split("—")[0]?.trim() || sh.id] = {
          campus_codes: assignedIds
            .map((cid) => campusById.get(cid)?.short_code)
            .filter(Boolean),
          basket_capacity_units: sh.basket_capacity_units,
        };
      }

      const nextSnap: AllocationSnapshot = {
        id: `eeee0000-0000-4000-8000-${String(Date.now()).slice(-12)}`,
        slot_id: selectedSlotId,
        service_date: serviceDate,
        campus_routes_json: campusRoutesJson,
        station_config_json: {
          stations: stations.length,
          compartments_total: stations.reduce((sum, s) => sum + s.compartments.length, 0),
        },
        shipper_assignment_json: shipperAssignmentJson,
        fee_rules_json: parsed.data,
        locked_at: new Date().toISOString(),
      };
      setSnapshots((prev) => [nextSnap, ...prev]);
    }

    setToast("Đã khóa Bản chụp Phân bổ (AllocationSnapshot) theo danh sách Cơ sở ↔ Shipper.");
    window.setTimeout(() => setToast(null), 4000);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-[#111827] sm:text-xl">
            <SlidersHorizontal className="h-5 w-5 text-[#0A4396]" aria-hidden="true" />
            Phân bổ Động theo Cơ sở &amp; Khóa Snapshot Đợt
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
            Gán trực tiếp Shipper ↔ Danh sách Cơ sở LHU bằng chip chọn nhanh và đóng băng cấu hình
            đợt giao.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenDeliveries && (
            <button
              type="button"
              onClick={onOpenDeliveries}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A4396] px-3 text-xs font-semibold text-white transition hover:bg-[#08357A]"
            >
              <MapPin className="h-3.5 w-3.5" />
              Điều phối ngăn A–F
            </button>
          )}
          {isLive && (
            <button
              type="button"
              onClick={() => void loadLiveAllocation()}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Làm mới
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl bg-[#16A34A] px-4 py-3 text-xs font-bold text-white sm:text-sm"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-bold text-red-900 sm:text-sm"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLive && !loading && campuses.length === 0 && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#F6D599] bg-[#FEF3C7]/60 p-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-sm font-extrabold text-[#7C2D12]">
              Chưa có danh sách 9 cơ sở LHU trên hệ thống
            </div>
            <p className="mt-0.5 text-xs text-[#B45309]">
              Bấm khởi tạo để tạo đủ Cơ sở 1–6, Khoa Dược (D), KTX (K) và TT GDTC (T) trước khi gắn
              ghim bản đồ, tạo quán hoặc phân tuyến Shipper.
            </p>
          </div>
          <button
            type="button"
            disabled={seedingCampuses}
            onClick={() => void handleSeedDefaultCampuses()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#0A4396] px-4 text-xs font-extrabold text-white transition hover:bg-[#08357A] disabled:opacity-60"
          >
            <MapPin className="h-4 w-4" />
            {seedingCampuses ? "Đang khởi tạo..." : "Khởi tạo 9 cơ sở LHU"}
          </button>
        </div>
      )}

      {isLive && !loading && campuses.length > 0 && (stations.length === 0 || slots.length === 0) && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#F6D599] bg-[#FEF3C7]/60 p-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-sm font-extrabold text-[#7C2D12]">
              Thiếu dữ liệu Trạm Ngăn A–F hoặc Đợt giao hàng mặc định
            </div>
            <p className="mt-0.5 text-xs text-[#B45309]">
              Hiện có {stations.length} trạm &amp; {slots.length} đợt giao. Bấm khởi tạo để tự tạo
              3 đợt giao (Sáng/Trưa/Chiều) và 1 trạm Ngăn A–F cho từng cơ sở chưa có trạm.
            </p>
          </div>
          <button
            type="button"
            disabled={seedingAllocation}
            onClick={() => void handleSeedDefaultAllocation()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#0A4396] px-4 text-xs font-extrabold text-white transition hover:bg-[#08357A] disabled:opacity-60"
          >
            <Clock className="h-4 w-4" />
            {seedingAllocation ? "Đang khởi tạo..." : "Khởi tạo Trạm & Đợt giao"}
          </button>
        </div>
      )}

      {/* PHẦN 1: GÁN SHIPPER ↔ DANH SÁCH CƠ SỞ (CAMPUS-FIRST MULTI-SELECT CHIPS) */}
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-extrabold text-[#111827]">
              <Bike className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
              1. Gán Shipper ↔ Danh sách Cơ sở phụ trách
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Chọn nhiều cơ sở cho từng Shipper thay vì chia cố định. Mọi thay đổi được lưu trực
              tiếp trước khi khóa Snapshot đợt.
            </p>
          </div>
          <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-extrabold text-[#15803D]">
            {shippers.length} Shipper · {activeCampusIds.length}/{campuses.length} cơ sở đang mở
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {shippers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B] lg:col-span-2">
              {loading
                ? "Đang tải danh sách Shipper..."
                : "Chưa có nhân sự Shipper nào được tạo trên hệ thống. Khi thêm tài khoản Shipper, bạn có thể gán cơ sở phụ trách ngay tại đây."}
            </div>
          ) : (
          shippers.map((sh) => {
            const draftIds = draftCampusesByShipper[sh.id] ?? sh.campus_ids;
            const hasChanges =
              draftIds.length !== sh.campus_ids.length ||
              draftIds.some((id) => !sh.campus_ids.includes(id));
            const saving = savingShipperId === sh.id;
            const shortName = sh.display_name.split("—")[0]?.trim() || sh.display_name;

            return (
              <div
                key={sh.id}
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#111827]">{shortName}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          sh.status === "ON_DUTY"
                            ? "bg-[#EBF3FF] text-[#0A4396]"
                            : sh.status === "AVAILABLE"
                              ? "bg-[#DCFCE7] text-[#15803D]"
                              : "bg-[#F1F5F9] text-[#64748B]"
                        }`}
                      >
                        {sh.status}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-[#64748B]">
                      Sức chứa giỏ xe:{" "}
                      <strong className="font-mono text-[#111827]">
                        {sh.basket_capacity_units} đv
                      </strong>{" "}
                      · Đang chọn:{" "}
                      <strong className="text-[#15803D]">
                        {formatShipperCampusSummary(draftIds, campuses)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectActiveForShipper(sh.id)}
                      className="rounded-lg border border-[#BBF7D0] bg-white px-2 py-1 text-[11px] font-bold text-[#15803D] transition hover:bg-[#DCFCE7]"
                    >
                      Cơ sở đang mở
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClearShipperCampuses(sh.id)}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#64748B] hover:text-[#111827]"
                    >
                      Xóa hết
                    </button>
                  </div>
                </div>

                {/* Chip chọn đa cơ sở */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {campuses.map((c) => {
                    const checked = draftIds.includes(c.id);
                    const isActiveCampus = c.status === "ACTIVE";
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => handleToggleShipperCampus(sh.id, c.id)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-extrabold transition ${
                          checked
                            ? "border-[#0A4396] bg-[#0A4396] text-white"
                            : isActiveCampus
                              ? "border-[#E2E8F0] bg-white text-[#111827] hover:border-[#0A4396]"
                              : "border-[#E2E8F0] bg-[#F1F5F9]/70 text-[#94A3B8] hover:border-[#64748B]"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            c.status === "ACTIVE"
                              ? "bg-[#16A34A]"
                              : c.status === "COMING_SOON"
                                ? "bg-[#D97706]"
                                : "bg-[#94A3B8]"
                          }`}
                        />
                        <span>{formatCampusCardCode(c.short_code)}</span>
                        {checked && <Check className="h-3 w-3 text-[#93C5FD]" />}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-2.5">
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    {hasChanges
                      ? "Có thay đổi chưa lưu"
                      : `Đã đồng bộ (${sh.campus_ids.length} cơ sở)`}
                  </span>
                  <button
                    type="button"
                    disabled={saving || !hasChanges}
                    onClick={() => void handleSaveShipperCampuses(sh)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#0A4396] px-3 text-xs font-extrabold text-white transition hover:bg-[#08357A] disabled:opacity-45"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "Đang lưu..." : "Lưu phân công"}
                  </button>
                </div>
              </div>
            );
          })
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Form chỉnh biểu phí 2 cấp & Khóa Snapshot */}
        <form
          onSubmit={(e) => void handleLockSnapshot(e)}
          className="space-y-4 rounded-3xl border border-[#E2E8F0] bg-white p-5 lg:col-span-6"
        >
          <h2 className="text-base font-extrabold text-[#111827]">
            2. Biểu phí 2 cấp &amp; Khóa Bản chụp Đợt
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#64748B]">Đợt giao áp dụng</label>
              <select
                value={selectedSlotId}
                disabled={loading || slots.length === 0}
                onChange={(e) => setSelectedSlotId(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-bold text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:text-[#64748B]"
              >
                {loading ? (
                  <option value="">Đang tải đợt giao...</option>
                ) : slots.length === 0 ? (
                  <option value="">Chưa có đợt giao đang mở</option>
                ) : (
                  slots.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {slot.label} ({slot.order_cutoff_at})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#64748B]">Ngày vận hành</label>
              <input
                type="date"
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-bold text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-[#64748B]">Phí đơn đầu (VNĐ)</label>
              <input
                type="number"
                min={0}
                step={500}
                value={feeRules.batch_base_fee_vnd}
                onChange={(e) =>
                  setFeeRules((r) => ({ ...r, batch_base_fee_vnd: Number(e.target.value) }))
                }
                className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm font-extrabold text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#64748B]">Thêm cùng quán</label>
              <input
                type="number"
                min={0}
                step={500}
                value={feeRules.batch_same_vendor_extra_vnd}
                onChange={(e) =>
                  setFeeRules((r) => ({
                    ...r,
                    batch_same_vendor_extra_vnd: Number(e.target.value),
                  }))
                }
                className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm font-extrabold text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#64748B]">Thêm khác quán</label>
              <input
                type="number"
                min={0}
                step={500}
                value={feeRules.batch_different_vendor_extra_vnd}
                onChange={(e) =>
                  setFeeRules((r) => ({
                    ...r,
                    batch_different_vendor_extra_vnd: Number(e.target.value),
                  }))
                }
                className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm font-extrabold text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#F6DCA8] bg-[#FEF3C7] p-3">
            <label className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#7C2D12] sm:text-sm">
              <span>Giao liền (EXPRESS — 12k/2km + 3k/km)</span>
              <input
                type="checkbox"
                checked={feeRules.express_enabled}
                onChange={(e) =>
                  setFeeRules((r) => ({ ...r, express_enabled: e.target.checked }))
                }
                className="h-5 w-5 accent-[#0A4396]"
              />
            </label>
            <p className="mt-1 text-xs text-[#B45309]">
              Mặc định <strong>Tạm khóa (OFF)</strong> để ưu tiên gom đơn theo chuyến tiết kiệm nhất
              cho sinh viên.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || !selectedSlotId}
            className="touch-ops flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-4 text-xs font-extrabold text-white transition hover:bg-[#08357A] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            KHÓA BẢN CHỤP ĐỢT (LOCK SNAPSHOT)
          </button>
        </form>

        {/* Tổng quan Trạm nhận & Lịch sử Snapshot */}
        <div className="space-y-4 lg:col-span-6">
          <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="flex items-center gap-1.5 text-base font-extrabold text-[#111827]">
              <MapPin className="h-4 w-4 text-[#0A4396]" aria-hidden="true" />
              3. Trạm nhận hàng &amp; Ngăn A–F theo Cơ sở
            </h2>
            <div className="mt-3 space-y-2">
              {stations.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-center text-xs text-[#64748B]">
                  {loading
                    ? "Đang tải danh sách trạm nhận hàng..."
                    : "Chưa có trạm Ngăn A–F nào. Bấm “Khởi tạo Trạm & Đợt giao” phía trên để tạo mặc định cho các cơ sở."}
                </div>
              ) : (
                stations.map((st) => {
                const campus = campusById.get(st.campus_id);
                return (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {campus && (
                          <span className="rounded-md bg-[#111827] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white">
                            {formatCampusCardCode(campus.short_code)}
                          </span>
                        )}
                        <span className="truncate text-sm font-extrabold text-[#111827]">
                          {st.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        Ngăn đang mở: <strong>{st.compartments.join(" · ")}</strong>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-extrabold text-[#15803D]">
                      {st.status}
                    </span>
                  </div>
                );
              })
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="flex items-center gap-1.5 text-base font-extrabold text-[#111827]">
              <Clock className="h-4 w-4 text-[#0A4396]" aria-hidden="true" />
              4. Lịch sử Snapshot đã khóa ({snapshots.length})
            </h2>
            <div className="mt-3 space-y-2">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 font-extrabold text-[#111827]">
                    <span>Ngày {snap.service_date}</span>
                    <span className="tabular-nums font-mono text-[#0A4396]">
                      Ship: {formatVnd(snap.fee_rules_json.batch_base_fee_vnd)} / +
                      {formatVnd(snap.fee_rules_json.batch_same_vendor_extra_vnd)} / +
                      {formatVnd(snap.fee_rules_json.batch_different_vendor_extra_vnd)}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-[#64748B]">
                    Cấu hình cơ sở:{" "}
                    <strong className="text-[#111827]">
                      {Object.keys(snap.campus_routes_json).length} mục tuyến
                    </strong>{" "}
                    · Shipper:{" "}
                    <strong className="text-[#111827]">
                      {Object.keys(snap.shipper_assignment_json).length} phân công
                    </strong>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                    EXPRESS: {snap.fee_rules_json.express_enabled ? "ĐANG MỞ" : "TẠM KHÓA"} · Khóa
                    lúc {snap.locked_at.slice(0, 16).replace("T", " ")}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
