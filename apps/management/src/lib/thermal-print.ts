import { PaperLabelSchema, type PaperLabel } from "@lhu-mini-mart/shared-types";

/**
 * Sinh ma trận họa tiết QR đơn giản cho mã đơn/cơ sở trên tem nhiệt 4 ô.
 * Tuyệt đối không chứa PII (không MSSV, không họ tên, không SĐT).
 */
export function buildLabelQrCells(seed: string): boolean[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: boolean[] = [];
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const isCorner = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
      if (isCorner) {
        cells.push(true);
      } else {
        hash = Math.imul(hash ^ (r * 31 + c * 17), 16777619);
        cells.push((hash & 1) === 1);
      }
    }
  }
  return cells;
}

function renderQrSvgString(seed: string): string {
  const cells = buildLabelQrCells(seed);
  const rects = cells
    .map((filled, i) => {
      if (!filled) return "";
      const r = Math.floor(i / 7);
      const c = i % 7;
      return `<rect x="${c * 10 + 1}" y="${r * 10 + 1}" width="8" height="8" rx="1.5" fill="#16213E"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 70" width="46" height="46">${rects}</svg>`;
}

const MASCOT_MINI_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="28" height="28">
  <circle cx="20" cy="21" r="14" fill="#FAF9F5" stroke="#16213E" stroke-width="2.5"/>
  <path d="M9 17 C11 8, 29 8, 31 17 Z" fill="#D85A2A" stroke="#16213E" stroke-width="2"/>
  <circle cx="15.5" cy="21.5" r="2" fill="#16213E"/>
  <circle cx="24.5" cy="21.5" r="2" fill="#16213E"/>
  <path d="M16 26 Q20 29 24 26" fill="none" stroke="#16213E" stroke-width="2" stroke-linecap="round"/>
</svg>`;

/**
 * Mở cửa sổ in tem nhiệt khổ 58mm chuẩn Privacy-by-Design (4 ô + Linh vật LHU + QR, ẩn MSSV/SĐT).
 */
export function printThermalLabels(labels: readonly PaperLabel[], headerTitle = "LHU MINI MART"): boolean {
  const safeLabels = labels.map((l) => PaperLabelSchema.parse(l));
  if (safeLabels.length === 0 || typeof window === "undefined") return false;

  const win = window.open("", "_blank", "width=380,height=600");
  if (!win) return false;

  const cardsHtml = safeLabels
    .map((l) => {
      const qrSeed = `LHU:#${l.order_short_code}:CS${l.campus_short_code}:${l.package_index}/${l.package_total}`;
      return `
        <div class="ticket">
          <div class="top">
            <div class="brand">
              ${MASCOT_MINI_SVG}
              <div>
                <div class="title">${headerTitle}</div>
                <div class="sub">TEM 4 Ô · ẨN MSSV</div>
              </div>
            </div>
            ${renderQrSvgString(qrSeed)}
          </div>
          <div class="grid">
            <div class="cell"><div class="k">CƠ SỞ</div><div class="v">CS ${l.campus_short_code}</div></div>
            <div class="cell"><div class="k">PHÒNG</div><div class="v">${l.room_code}</div></div>
            <div class="cell accent"><div class="k">MÃ ĐƠN</div><div class="v">#${l.order_short_code}</div></div>
            <div class="cell"><div class="k">KIỆN</div><div class="v">${l.package_index}/${l.package_total}</div></div>
          </div>
        </div>
      `;
    })
    .join("");

  win.document.write(`<!doctype html>
  <html lang="vi">
  <head>
    <meta charset="utf-8" />
    <title>In tem nhiệt 4 ô — LHU Mini Mart</title>
    <style>
      @page { size: 58mm auto; margin: 2mm; }
      body { font-family: ui-sans-serif, system-ui, sans-serif; margin: 0; padding: 8px; color: #16213E; }
      .ticket { border: 2px dashed #16213E; border-radius: 10px; padding: 8px; margin-bottom: 10px; page-break-inside: avoid; }
      .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
      .brand { display: flex; align-items: center; gap: 6px; }
      .title { font-size: 11px; font-weight: 900; letter-spacing: 0.04em; }
      .sub { font-size: 9px; font-weight: 700; color: #52607A; }
      .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; text-align: center; }
      .cell { border: 1.5px solid #16213E; border-radius: 6px; padding: 4px 2px; }
      .cell.accent { background: #16213E; color: #FFFFFF; }
      .k { font-size: 8px; font-weight: 700; opacity: 0.8; }
      .v { font-size: 14px; font-weight: 900; margin-top: 2px; }
    </style>
  </head>
  <body>
    ${cardsHtml}
    <script>window.onload = function(){ window.print(); };</script>
  </body>
  </html>`);
  win.document.close();
  return true;
}
