import { useState, type FormEvent } from "react";
import { DEFAULT_DELIVERY_FEE_RULES } from "@lhu-mini-mart/lhu-delivery-engine";
import {
  DeliveryFeeRulesSchema,
  type AllocationSnapshot,
  type DeliveryFeeRules,
} from "@lhu-mini-mart/shared-types";
import { CheckCircle2, Clock, Lock, MapPin, ShieldAlert, SlidersHorizontal } from "lucide-react";
import { useAuth } from "../../lib/auth-context";
import { formatVnd } from "../../lib/format";
import {
  SANDBOX_SHIPPERS,
  SANDBOX_SLOTS,
  SANDBOX_SNAPSHOTS,
  SANDBOX_STATIONS,
} from "../../lib/sandbox-data";

export function AllocationConfigPage() {
  const { api, session } = useAuth();
  const [feeRules, setFeeRules] = useState<DeliveryFeeRules>({ ...DEFAULT_DELIVERY_FEE_RULES });
  const [selectedSlotId, setSelectedSlotId] = useState(SANDBOX_SLOTS[0]!.id);
  const [serviceDate, setServiceDate] = useState("2026-12-09");
  const [snapshots, setSnapshots] = useState<AllocationSnapshot[]>(SANDBOX_SNAPSHOTS);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function handleLockSnapshot(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = DeliveryFeeRulesSchema.safeParse(feeRules);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Thông số biểu phí chưa hợp lệ.");
      return;
    }

    if (session && !session.isSandboxMode) {
      try {
        const created = await api.lockAllocationSnapshot({
          slot_id: selectedSlotId,
          service_date: serviceDate,
          fee_rules: parsed.data,
        });
        setSnapshots((prev) => [created, ...prev]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Không thể khóa snapshot đợt.");
        return;
      }
    } else {
      const nextSnap: AllocationSnapshot = {
        id: `eeee0000-0000-4000-8000-${String(Date.now()).slice(-12)}`,
        slot_id: selectedSlotId,
        service_date: serviceDate,
        zone_config_json: { active_zones: ["ZONE_A", "ZONE_B"] },
        station_config_json: { stations: SANDBOX_STATIONS.length },
        shipper_assignment_json: { shippers: SANDBOX_SHIPPERS.length },
        fee_rules: parsed.data,
        locked_at: new Date().toISOString(),
      };
      setSnapshots((prev) => [nextSnap, ...prev]);
    }

    setToast("Đã khóa Bản chụp Phân bổ (AllocationSnapshot) — chống thay đổi hồi tố đơn đã chốt.");
    window.setTimeout(() => setToast(null), 4000);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-black text-slate-950">
            <SlidersHorizontal className="h-5 w-5 text-[#FF5A1F]" aria-hidden="true" />
            Cấu hình Phân bổ Động & Khóa Snapshot Đợt
          </h1>
          <p className="text-sm text-slate-600">
            Mọi thông số vùng, trạm, giỏ xe, khung giờ & biểu phí đều chỉnh động không cần sửa code.
          </p>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-bold text-red-900"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Form chỉnh biểu phí 2 cấp & Khóa Snapshot */}
        <form
          onSubmit={(e) => void handleLockSnapshot(e)}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6"
        >
          <h2 className="text-base font-black text-slate-950">
            1. Biểu phí 2 cấp & Khóa Bản chụp Đợt
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700">Đợt giao áp dụng</label>
              <select
                value={selectedSlotId}
                onChange={(e) => setSelectedSlotId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              >
                {SANDBOX_SLOTS.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    {slot.label} ({slot.order_cutoff_at})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Ngày vận hành</label>
              <input
                type="date"
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-slate-700">Phí đơn đầu (VNĐ)</label>
              <input
                type="number"
                min={0}
                step={500}
                value={feeRules.batch_base_fee_vnd}
                onChange={(e) =>
                  setFeeRules((r) => ({ ...r, batch_base_fee_vnd: Number(e.target.value) }))
                }
                className="tabular-nums mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-extrabold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Thêm cùng quán</label>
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
                className="tabular-nums mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-extrabold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Thêm khác quán</label>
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
                className="tabular-nums mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-extrabold"
              />
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <label className="flex items-center justify-between gap-2 text-sm font-extrabold text-amber-950">
              <span>Giao liền (EXPRESS — 12k/2km + 3k/km)</span>
              <input
                type="checkbox"
                checked={feeRules.express_enabled}
                onChange={(e) =>
                  setFeeRules((r) => ({ ...r, express_enabled: e.target.checked }))
                }
                className="h-5 w-5 accent-[#FF5A1F]"
              />
            </label>
            <p className="mt-1 text-xs text-amber-900">
              Mặc định <strong>Tạm khóa (OFF)</strong> ở giai đoạn MVP để gom đơn theo chuyến tiết
              kiệm nhất cho sinh viên.
            </p>
          </div>

          <button
            type="submit"
            className="touch-ops flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] px-4 text-sm font-extrabold text-white transition hover:bg-[#E04810]"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            KHÓA BẢN CHỤP ĐỢT (LOCK SNAPSHOT)
          </button>
        </form>

        {/* Tổng quan Trạm nhận, Khung giờ & Lịch sử Snapshot */}
        <div className="space-y-4 lg:col-span-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="flex items-center gap-1.5 text-base font-black text-slate-950">
              <MapPin className="h-4 w-4 text-[#FF5A1F]" aria-hidden="true" />
              2. Trạm nhận hàng & Ngăn A–F đang hoạt động
            </h2>
            <div className="mt-3 space-y-2">
              {SANDBOX_STATIONS.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-sm font-extrabold text-slate-950">{st.name}</div>
                    <div className="text-xs text-slate-600">
                      Ngăn đang mở: <strong>{st.compartments.join(" · ")}</strong>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-900">
                    {st.status}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="flex items-center gap-1.5 text-base font-black text-slate-950">
              <Clock className="h-4 w-4 text-[#FF5A1F]" aria-hidden="true" />
              3. Lịch sử Snapshot đã khóa ({snapshots.length})
            </h2>
            <div className="mt-3 space-y-2">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between font-extrabold text-slate-950">
                    <span>Ngày {snap.service_date}</span>
                    <span className="tabular-nums text-[#D9410B]">
                      Ship: {formatVnd(snap.fee_rules.batch_base_fee_vnd)} / +
                      {formatVnd(snap.fee_rules.batch_same_vendor_extra_vnd)} / +
                      {formatVnd(snap.fee_rules.batch_different_vendor_extra_vnd)}
                    </span>
                  </div>
                  <div className="mt-1 text-slate-500">
                    EXPRESS: {snap.fee_rules.express_enabled ? "ĐANG MỞ" : "TẠM KHÓA"} · Khóa lúc{" "}
                    {snap.locked_at.slice(0, 16).replace("T", " ")}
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
