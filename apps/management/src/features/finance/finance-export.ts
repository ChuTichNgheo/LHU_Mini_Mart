import type { SandboxSettlementRow } from "../../lib/sandbox-data";

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Tạo chuỗi CSV chuẩn UTF-8 BOM (\uFEFF) để mở trực tiếp bằng Excel không lỗi dấu tiếng Việt.
 */
export function buildSettlementCsv(rows: readonly SandboxSettlementRow[]): string {
  const header = [
    "Ma_Quan",
    "Ten_Quan",
    "Doanh_Thu_Gop_VND",
    "Hoa_Hong_San_VND",
    "Tranh_Chap_Cho_VND",
    "Thuc_Tra_Quan_VND",
    "Trang_Thai_Chi_Tra",
    "Ma_Giao_Dich_Ngan_Hang",
    "Thoi_Gian_Tra",
  ];

  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [
        r.vendor_id,
        r.vendor_name,
        r.gross_completed_amount,
        r.commission_deducted,
        r.pending_dispute_amount,
        r.net_payable_amount,
        r.payout_status,
        r.payout_tx_ref ?? "",
        r.paid_at ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];

  return `\uFEFF${lines.join("\n")}`;
}

export function downloadCsvFile(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
