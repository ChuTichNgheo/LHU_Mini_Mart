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
 * Hiển thị đúng 4 ô (Cơ sở · Phòng · Mã đơn #042 · Kiện 1/2) + Linh vật LHU SVG mini + QR.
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
      className="rounded-2xl border-2 border-dashed border-[#C2D1E3] bg-[#FAF9F5] p-3"
      aria-label="Khung 4 ô chép hoặc in tem nhiệt dán túi"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#52607A]">
        <div className="flex items-center gap-2">
          {/* Linh vật LHU mini SVG */}
          <svg
            viewBox="0 0 40 40"
            className="h-6 w-6 shrink-0"
            aria-hidden="true"
          >
            <circle cx="20" cy="21" r="14" fill="#FAF9F5" stroke="#16213E" strokeWidth="2.5" />
            <path d="M9 17 C11 8, 29 8, 31 17 Z" fill="#D85A2A" stroke="#16213E" strokeWidth="2" />
            <circle cx="15.5" cy="21.5" r="2" fill="#16213E" />
            <circle cx="24.5" cy="21.5" r="2" fill="#16213E" />
            <path d="M16 26 Q20 29 24 26" fill="none" stroke="#16213E" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="uppercase tracking-wide text-[#16213E]">Tem nhiệt 4 ô</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#BDE3DD] bg-[#EAF6F4] px-2 py-0.5 text-[10px] font-extrabold text-[#175F58]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Ẩn MSSV
          </span>
        </div>

        {showPrintButton && (
          <button
            type="button"
            onClick={() => printThermalLabels(safeLabels)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#16213E] px-2.5 text-[11px] font-extrabold text-[#FAF9F5] transition hover:bg-[#D85A2A]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            In tem ({safeLabels.length})
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-4 gap-1.5 text-center">
          <div className="rounded-xl border border-[#D8E2EE] bg-white px-1.5 py-2">
            <div className="text-[10px] font-bold uppercase text-[#52607A]">Cơ sở</div>
            <div className="tabular-nums text-base font-black text-[#16213E] sm:text-lg">
              CS {primary.campus_short_code}
            </div>
          </div>

          <div className="rounded-xl border border-[#D8E2EE] bg-white px-1.5 py-2">
            <div className="text-[10px] font-bold uppercase text-[#52607A]">Phòng</div>
            <div className="tabular-nums text-base font-black text-[#16213E] sm:text-lg">
              {primary.room_code}
            </div>
          </div>

          <div className="rounded-xl border border-[#F5C6B3] bg-[#FFF1EB] px-1.5 py-2">
            <div className="text-[10px] font-bold uppercase text-[#B84217]">Mã đơn</div>
            <div className="tabular-nums text-base font-black text-[#D85A2A] sm:text-lg">
              #{primary.order_short_code}
            </div>
          </div>

          <div className="rounded-xl border border-[#D8E2EE] bg-white px-1.5 py-2">
            <div className="text-[10px] font-bold uppercase text-[#52607A]">Kiện</div>
            <div className="tabular-nums text-base font-black text-[#16213E] sm:text-lg">
              {packageSummary}
            </div>
          </div>
        </div>

        {/* QR mini nhận diện kiện hàng (không chứa PII) */}
        <div className="hidden shrink-0 rounded-xl border border-[#D8E2EE] bg-white p-1.5 sm:block">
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
                  rx={1.5}
                  fill="#16213E"
                />
              );
            })}
          </svg>
        </div>
      </div>

      {safeLabels.length > 1 && (
        <p className="mt-1.5 text-[11px] font-bold text-[#9A5E0A]">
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
 * Dải Tem Giao Hàng 1 dòng gọn gàng cho Merchant KDS v3 (Privacy-by-Design — cấm lộ MSSV/SĐT).
 * Bấm vào 4 ô để xem bản phóng to chép tay; bấm nút "In tem" để xuất lệnh in nhiệt có Linh vật & QR.
 */
export function CompactThermalStrip({ labels, onInspect }: CompactThermalStripProps) {
  const safeLabels = labels.map((label) => PaperLabelSchema.parse(label));
  const primary = safeLabels[0];
  if (!primary) return null;

  const packageSummary =
    safeLabels.length > 1
      ? `${primary.package_index}/${primary.package_total}`
      : `${primary.package_index}/${primary.package_total}`;

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFEAE0] bg-[#FAF8F4] px-2.5 py-2"
      aria-label="Thông tin tem giao hàng ẩn danh"
    >
      <button
        type="button"
        onClick={onInspect}
        title="Bấm để phóng to khung 4 ô chép tay"
        className="flex min-w-0 flex-wrap items-center gap-1.5 text-left transition hover:opacity-80"
      >
        <span className="rounded-md border border-[#E6DFD3] bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#16213E]">
          CS {primary.campus_short_code}
        </span>
        <span className="rounded-md border border-[#E6DFD3] bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#16213E]">
          P.{primary.room_code}
        </span>
        <span className="rounded-md border border-[#F5C6B3] bg-[#FFF1EB] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#B84217]">
          #{primary.order_short_code}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-[#E6DFD3] bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#52607A]">
          <ShieldCheck className="h-3 w-3 text-[#1F7A72]" aria-hidden="true" />
          Kiện {packageSummary}
        </span>
      </button>

      <button
        type="button"
        onClick={() => printThermalLabels(safeLabels)}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#D6CCBC] bg-white px-2.5 text-[11px] font-bold text-[#16213E] transition hover:border-[#16213E] hover:bg-[#16213E] hover:text-white"
      >
        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
        In tem ({safeLabels.length})
      </button>
    </div>
  );
}
