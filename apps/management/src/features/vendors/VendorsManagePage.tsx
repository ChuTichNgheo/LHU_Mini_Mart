import { useState } from "react";
import type { VendorConfirmationMode } from "@lhu-mini-mart/shared-types";
import { CheckCircle2, ShieldAlert, ShieldCheck, Store } from "lucide-react";
import { SANDBOX_COMPLIANCES, SANDBOX_VENDORS, type SandboxVendorWithMetrics } from "../../lib/sandbox-data";

export function VendorsManagePage() {
  const [vendors, setVendors] = useState<SandboxVendorWithMetrics[]>(SANDBOX_VENDORS);
  const [toast, setToast] = useState<string | null>(null);

  function toggleConfirmationMode(vendorId: string) {
    setVendors((prev) =>
      prev.map((v) => {
        if (v.id !== vendorId) return v;
        const nextMode: VendorConfirmationMode =
          v.confirmation_mode === "SELF_MANAGED" ? "LHU_ASSISTED" : "SELF_MANAGED";
        return { ...v, confirmation_mode: nextMode };
      })
    );
    setToast("Đã cập nhật cơ chế xác nhận Hybrid cho quán.");
    window.setTimeout(() => setToast(null), 3000);
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-black text-[#1C1E21] sm:text-xl">
          <Store className="h-5 w-5 text-[#FF5A1F]" />
          Quán Đối tác, Hybrid &amp; ATTP
        </h1>
        <p className="text-sm text-slate-600">
          Theo dõi cơ chế xác nhận Hybrid, tỷ lệ hoa hồng 5% và hồ sơ tuân thủ eKYC/ATTP (NĐ 248/2026).
        </p>
      </div>

      {toast && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-[#1C1E21] px-4 py-2.5 text-sm font-bold text-white">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF5A1F]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {vendors.map((v) => {
          const compliance = SANDBOX_COMPLIANCES[v.id];
          return (
            <div key={v.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-base font-black text-slate-950">{v.name}</div>
                  <div className="text-xs font-semibold text-slate-500">
                    Hoa hồng hiện tại: <strong>{Math.round(v.current_commission_rate * 100)}%</strong> ·
                    Công suất: {v.total_portions_per_slot} suất/đợt
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-800">
                  {v.vendor_status}
                </span>
              </div>

              {compliance && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between font-extrabold">
                    <span className="inline-flex items-center gap-1">
                      {compliance.is_eligible ? (
                        <ShieldCheck className="h-4 w-4 text-emerald-700" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 text-amber-700" />
                      )}
                      Hồ sơ pháp lý: {compliance.is_eligible ? "Đủ điều kiện" : "Cần bổ sung ATTP"}
                    </span>
                    <span className="text-slate-600">
                      STK: {compliance.payout_bank_code} {compliance.payout_bank_account_masked}
                    </span>
                  </div>
                  <div className="mt-1 text-slate-600">
                    eKYC: <strong>{compliance.ekyc_status}</strong> · ATTP:{" "}
                    <strong>{compliance.food_safety_status}</strong>
                  </div>
                </div>
              )}

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs font-bold text-[#4B5563]">
                  Cơ chế xác nhận: <strong className="text-[#1C1E21]">{v.confirmation_mode}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => toggleConfirmationMode(v.id)}
                  className="touch-ops h-11 rounded-xl border border-[#FFE0D1] bg-[#FFF4EE] px-3.5 text-xs font-extrabold text-[#C2410C] hover:border-[#FF5A1F]"
                >
                  Đổi sang {v.confirmation_mode === "SELF_MANAGED" ? "LHU_ASSISTED" : "SELF_MANAGED"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
