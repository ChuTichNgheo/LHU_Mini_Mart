import { PaperLabelSchema, type PaperLabel } from "@lhu-mini-mart/shared-types";
import { Printer, ShieldCheck } from "lucide-react";
import { useMemo } from "react";
import { buildLabelQrCells, printThermalLabels } from "../lib/thermal-print";

interface PaperLabelCardProps {
  readonly labels: readonly PaperLabel[];
  readonly showPrintButton?: boolean;
}

/**
 * KHUNG 4 Ô TEM GIẤY / IN TEM NHIỆT — PRIVACY-BY-DESIGN (Luật 91/2025/QH15).
 * Hiển thị đúng 4 ô (Cơ sở · Phòng/Mã nhận · Mã đơn #042 · Kiện 1/2) + QR sắc nét.
 * Xác thực qua `PaperLabelSchema.strict()` để chắc chắn tuyệt đối không chứa MSSV/Họ tên/SĐT.
 */
export function PaperLabelCard({ labels, showPrintButton = true }: PaperLabelCardProps) {
  const safeLabels = labels.map((label) => PaperLabelSchema.parse(label));
  const primary = safeLabels[0];

  const qrCells = useMemo(() => {
    if (!primary) return [];
    return buildLabelQrCells(
      `LHU:#${primary.order_short_code}:CS${primary.campus_short_code}:${primary.package_index}/${primary.package_total}`
    );
  }, [primary]);

  if (!primary) return null;

  const packageSummary =
    safeLabels.length > 1
      ? `1..${primary.package_total}/${primary.package_total}`
      : `${primary.package_index}/${primary.package_total}`;

  return (
    <div
      className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3"
      aria-label="Khung 4 ô chép hoặc in tem nhiệt dán túi"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#64748B]">
        <div className="flex items-center gap-2">
          <span className="font-bold uppercase tracking-wide text-[#111827]">Tem nhiệt 4 ô</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#16A34A]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Ẩn MSSV
          </span>
        </div>

        {showPrintButton && (
          <button
            type="button"
            onClick={() => printThermalLabels(safeLabels)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A4396] px-2.5 text-[11px] font-semibold text-white transition hover:bg-[#08357A]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            In tem ({safeLabels.length})
          </button>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        <div className="grid flex-1 grid-cols-4 divide-x divide-[#E2E8F0] overflow-hidden rounded-lg border border-[#E2E8F0] bg-white text-center">
          <div className="px-1.5 py-2">
            <div className="text-[10px] font-semibold uppercase text-[#64748B]">Cơ sở</div>
            <div className="font-mono text-base font-bold text-[#111827] tabular-nums sm:text-lg">
              CS {primary.campus_short_code}
            </div>
          </div>

          <div className="px-1.5 py-2">
            <div className="text-[10px] font-semibold uppercase text-[#64748B]">Mã nhận</div>
            <div className="font-mono text-base font-bold text-[#111827] tabular-nums sm:text-lg">
              {primary.room_code}
            </div>
          </div>

          <div className="bg-[#EBF3FF] px-1.5 py-2">
            <div className="text-[10px] font-semibold uppercase text-[#0A4396]">Mã đơn</div>
            <div className="font-mono text-base font-bold text-[#0A4396] tabular-nums sm:text-lg">
              #{primary.order_short_code}
            </div>
          </div>

          <div className="px-1.5 py-2">
            <div className="text-[10px] font-semibold uppercase text-[#64748B]">Kiện</div>
            <div className="font-mono text-base font-bold text-[#111827] tabular-nums sm:text-lg">
              {packageSummary}
            </div>
          </div>
        </div>

        {/* QR mini nhận diện kiện hàng (không chứa PII) */}
        <div className="hidden shrink-0 rounded-lg border border-[#E2E8F0] bg-white p-1.5 sm:block">
          <svg
            viewBox="0 0 70 70"
            className="h-11 w-11"
            role="img"
            aria-label={`QR tem #${primary.order_short_code}`}
          >
            {qrCells.map((filled, idx) => {
              if (!filled) return null;
              const r = Math.floor(idx / 7);
              const c = idx % 7;
              return (
                <rect
                  key={idx}
                  x={c * 10 + 1}
                  y={r * 10 + 1}
                  width={8}
                  height={8}
                  rx={1}
                  fill="#111827"
                />
              );
            })}
          </svg>
        </div>
      </div>

      {safeLabels.length > 1 && (
        <p className="mt-1.5 text-[11px] font-semibold text-[#D97706]">
          Tách {safeLabels.length} tem riêng:{" "}
          {safeLabels.map((l) => `${l.package_index}/${l.package_total}`).join(" và ")}.
        </p>
      )}
    </div>
  );
}

interface CompactThermalStripProps {
  readonly labels: readonly PaperLabel[];
  readonly onInspect?: () => void;
}

/**
 * Dải Tem 4 Ô sắc nét 1 dòng theo thiết kế Mobile KDS (Privacy-by-Design — cấm lộ MSSV/SĐT).
 * [ CS 3 | B482 | #042 | 1/1 ] + nút In tem nhiệt 58mm.
 */
export function CompactThermalStrip({ labels, onInspect }: CompactThermalStripProps) {
  const safeLabels = labels.map((label) => PaperLabelSchema.parse(label));
  const primary = safeLabels[0];
  if (!primary) return null;

  const packageSummary = `${primary.package_index}/${primary.package_total}`;

  return (
    <div
      className="flex items-center gap-2"
      aria-label="Thông tin tem giao hàng ẩn danh"
    >
      <button
        type="button"
        onClick={onInspect}
        title="Bấm để xem bản phóng to 4 ô & QR"
        className="grid flex-1 grid-cols-4 divide-x divide-[#E2E8F0] overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-center font-mono text-xs font-semibold text-[#111827] tabular-nums transition hover:border-[#0A4396]"
      >
        <span className="px-1.5 py-2">CS {primary.campus_short_code}</span>
        <span className="px-1.5 py-2">{primary.room_code}</span>
        <span className="px-1.5 py-2 font-bold text-[#0A4396]">#{primary.order_short_code}</span>
        <span className="px-1.5 py-2 text-[#64748B]">{packageSummary}</span>
      </button>

      <button
        type="button"
        onClick={() => printThermalLabels(safeLabels)}
        title={`In ${safeLabels.length} tem nhiệt 58mm`}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] hover:bg-[#EBF3FF] hover:text-[#0A4396]"
      >
        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">In tem</span>
      </button>
    </div>
  );
}
