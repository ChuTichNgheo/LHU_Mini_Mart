import { useMemo, useState } from "react";
import { VendorSettlementSchema } from "@lhu-mini-mart/shared-types";
import { CheckCircle2, Download, Landmark, Lock, ShieldCheck, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast as sonnerToast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import { formatVnd } from "../../lib/format";
import {
  SANDBOX_SETTLEMENTS,
  SANDBOX_SETTLEMENT_BATCH,
  type SandboxSettlementRow,
} from "../../lib/sandbox-data";
import { buildSettlementCsv, downloadCsvFile } from "./finance-export";

/**
 * Chuyển trạng thái chi trả đối soát 95%/5% với bất biến chống chi trả 2 lần:
 * - Chỉ duyệt được từ `UNPAID` -> `APPROVED`.
 * - Chỉ chi trả được từ `APPROVED` -> `PAID` kèm `payout_idempotency_key` & `payout_tx_ref`.
 * - Nếu đã `PAID`, từ chối mọi thao tác chi trả lại (chống double-payout).
 */
export function transitionSettlementPayout(
  row: SandboxSettlementRow,
  action: "APPROVE" | "PAY",
  actorId: string,
  txRef?: string
): { readonly ok: true; readonly next: SandboxSettlementRow } | { readonly ok: false; readonly reason: string } {
  if (row.payout_status === "PAID") {
    return { ok: false, reason: "Khoản đối soát này đã được chuyển khoản (PAID) — khóa chống chi trả trùng." };
  }

  if (action === "APPROVE") {
    if (row.payout_status !== "UNPAID") {
      return { ok: false, reason: "Chỉ có thể duyệt khoản đối soát đang ở trạng thái UNPAID." };
    }
    const next: SandboxSettlementRow = {
      ...row,
      payout_status: "APPROVED",
      approved_by: actorId,
    };
    VendorSettlementSchema.parse({
      id: next.id,
      batch_id: next.batch_id,
      vendor_id: next.vendor_id,
      gross_completed_amount: next.gross_completed_amount,
      commission_deducted: next.commission_deducted,
      pending_dispute_amount: next.pending_dispute_amount,
      net_payable_amount: next.net_payable_amount,
      payout_status: next.payout_status,
      payout_idempotency_key: next.payout_idempotency_key,
      payout_tx_ref: next.payout_tx_ref,
      approved_by: next.approved_by,
      paid_at: next.paid_at,
    });
    return { ok: true, next };
  }

  if (row.payout_status !== "APPROVED") {
    return { ok: false, reason: "Bắt buộc duyệt đối soát (APPROVED) trước khi xác nhận chuyển khoản." };
  }

  const cleanRef = (txRef ?? "").trim();
  if (cleanRef.length < 4) {
    return { ok: false, reason: "Vui lòng nhập mã giao dịch ngân hàng (tối thiểu 4 ký tự)." };
  }

  const next: SandboxSettlementRow = {
    ...row,
    payout_status: "PAID",
    payout_idempotency_key: `PAYOUT-${row.batch_id.slice(-4)}-${row.id.slice(-6)}`,
    payout_tx_ref: cleanRef,
    paid_at: new Date().toISOString(),
  };

  return { ok: true, next };
}

export function FinanceSettlementPage() {
  const { api, session } = useAuth();
  const [rows, setRows] = useState<SandboxSettlementRow[]>(SANDBOX_SETTLEMENTS);
  const [txRefs, setTxRefs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const actorId = session?.user.id ?? "11111111-1111-4111-8111-111111111103";

  const kpi = useMemo(() => {
    const gross = rows.reduce((s, r) => s + r.gross_completed_amount, 0);
    const commission = rows.reduce((s, r) => s + r.commission_deducted, 0);
    const netVendor = rows.reduce((s, r) => s + r.net_payable_amount, 0);
    return { gross, commission, netVendor };
  }, [rows]);

  const chartData = useMemo(
    () =>
      rows.map((r) => ({
        name: r.vendor_name.slice(0, 16),
        "Doanh thu gộp": r.gross_completed_amount,
        "Trả quán (95%)": r.net_payable_amount,
        "Lãi hoa hồng": r.commission_deducted,
      })),
    [rows]
  );

  function handleExportCsv() {
    const csv = buildSettlementCsv(rows);
    downloadCsvFile(csv, `LHU-DoiSoat-${SANDBOX_SETTLEMENT_BATCH.batch_code}.csv`);
    sonnerToast.success("Đã xuất file CSV đối soát chuẩn Excel tiếng Việt!");
  }

  function notify(msg: string) {
    setError(null);
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 4000);
  }

  async function handleApprove(row: SandboxSettlementRow) {
    const res = transitionSettlementPayout(row, "APPROVE", actorId);
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    if (session && !session.isSandboxMode) {
      await api.approveVendorSettlement(row.id);
    }
    setRows((prev) => prev.map((r) => (r.id === row.id ? res.next : r)));
    notify(`Đã duyệt đối soát 95%/5% cho ${row.vendor_name}.`);
  }

  async function handlePay(row: SandboxSettlementRow) {
    const enteredRef = txRefs[row.id] ?? `FT${Date.now().toString().slice(-9)}`;
    const res = transitionSettlementPayout(row, "PAY", actorId, enteredRef);
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    if (session && !session.isSandboxMode) {
      await api.payVendorSettlement(row.id, {
        payout_idempotency_key: res.next.payout_idempotency_key!,
        payout_tx_ref: res.next.payout_tx_ref!,
      });
    }
    setRows((prev) => prev.map((r) => (r.id === row.id ? res.next : r)));
    notify(
      `Đã xác nhận chuyển ${formatVnd(row.net_payable_amount)} cho ${row.vendor_name} (Khóa chống chi trả trùng).`
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-black text-[#1C1E21] sm:text-xl">
            <Landmark className="h-5 w-5 text-[#FF5A1F]" />
            Đối soát Từng Đợt (95% / 5%)
          </h1>
          <p className="text-sm text-slate-600">
            Kỳ đối soát: <strong>{SANDBOX_SETTLEMENT_BATCH.batch_code}</strong> · Khóa idempotency
            chống chi trả 2 lần.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6F4] px-3 py-1 text-xs font-extrabold text-[#175F58]">
            <ShieldCheck className="h-4 w-4" /> Chống chi trả trùng (Idempotent)
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#16213E] px-3.5 text-xs font-extrabold text-[#FAF9F5] transition hover:bg-[#D85A2A]"
          >
            <Download className="h-3.5 w-3.5 text-[#F8B08E]" />
            Xuất CSV (Excel)
          </button>
        </div>
      </div>

      {/* 3 Thẻ KPI + Biểu đồ Lãi thực Recharts */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] p-4">
          <div className="text-[11px] font-bold uppercase text-[#52607A]">Tổng doanh thu gộp</div>
          <div className="mt-1 font-mono text-xl font-black text-[#16213E]">
            {formatVnd(kpi.gross)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] p-4">
          <div className="text-[11px] font-bold uppercase text-[#52607A]">Thực trả Quán (95%)</div>
          <div className="mt-1 font-mono text-xl font-black text-[#D85A2A]">
            {formatVnd(kpi.netVendor)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#BDE3DD] bg-[#EAF6F4] p-4">
          <div className="text-[11px] font-bold uppercase text-[#175F58]">Lãi hoa hồng sàn (5%)</div>
          <div className="mt-1 font-mono text-xl font-black text-[#175F58]">
            {formatVnd(kpi.commission)}
          </div>
        </div>
      </div>

      <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 sm:p-5">
        <h2 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
          <TrendingUp className="h-4 w-4 text-[#D85A2A]" />
          Biểu đồ Doanh thu &amp; Lãi thực theo Quán (Recharts)
        </h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#D8E2EE" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#52607A" }} />
              <YAxis tick={{ fontSize: 11, fill: "#52607A" }} />
              <Tooltip formatter={(val) => formatVnd(Number(val))} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Doanh thu gộp" fill="#16213E" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Trả quán (95%)" fill="#D85A2A" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Lãi hoa hồng" fill="#1F7A72" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {toast && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-900">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {rows.map((row) => (
          <div
            key={row.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-950">{row.vendor_name}</h2>
                <div className="text-xs font-semibold text-slate-500">
                  Tài khoản nhận tiền (che số): <strong>{row.bank_masked}</strong>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-black ${
                  row.payout_status === "PAID"
                    ? "bg-emerald-100 text-emerald-950"
                    : row.payout_status === "APPROVED"
                      ? "bg-amber-100 text-amber-950"
                      : "bg-slate-100 text-slate-800"
                }`}
              >
                {row.payout_status}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-4">
              <div>
                <div className="text-slate-500">Tổng thu hoàn tất</div>
                <div className="tabular-nums text-sm font-black text-slate-950">
                  {formatVnd(row.gross_completed_amount)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Hoa hồng 5%</div>
                <div className="tabular-nums text-sm font-black text-slate-800">
                  −{formatVnd(row.commission_deducted)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Tạm giữ tranh chấp</div>
                <div className="tabular-nums text-sm font-black text-amber-800">
                  −{formatVnd(row.pending_dispute_amount)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Thực chi cho quán</div>
                <div className="tabular-nums text-base font-black text-emerald-800">
                  {formatVnd(row.net_payable_amount)}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
              {row.payout_status === "UNPAID" && (
                <button
                  type="button"
                  onClick={() => void handleApprove(row)}
                  className="touch-ops h-11 w-full rounded-xl bg-[#FF5A1F] px-4 text-xs font-extrabold text-white transition hover:bg-[#E04810] sm:w-auto"
                >
                  1. DUYỆT ĐỐI SOÁT (APPROVED)
                </button>
              )}

              {row.payout_status === "APPROVED" && (
                <>
                  <input
                    type="text"
                    value={txRefs[row.id] ?? ""}
                    onChange={(e) =>
                      setTxRefs((prev) => ({ ...prev, [row.id]: e.target.value }))
                    }
                    placeholder="Mã GD ngân hàng (VD: FT26343...)"
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 text-xs font-bold text-[#1C1E21] focus:border-[#FF5A1F] focus:bg-white focus:outline-none sm:w-64"
                  />
                  <button
                    type="button"
                    onClick={() => void handlePay(row)}
                    className="touch-ops h-11 w-full shrink-0 rounded-xl bg-emerald-700 px-4 text-xs font-extrabold text-white hover:bg-emerald-800 sm:w-auto"
                  >
                    2. XÁC NHẬN ĐÃ CHUYỂN KHOẢN
                  </button>
                </>
              )}

              {row.payout_status === "PAID" && (
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-900">
                  <Lock className="h-3.5 w-3.5" />
                  Đã chi trả · Mã GD: {row.payout_tx_ref} (Khóa chống trả trùng)
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
