/**
 * Tiện ích định dạng hiển thị & Privacy-by-Design cho Management Portal.
 */

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}đ`;
}

export function formatTimeShort(isoOrHHmm: string): string {
  if (/^\d{2}:\d{2}$/.test(isoOrHHmm)) {
    return isoOrHHmm;
  }
  const date = new Date(isoOrHHmm);
  if (Number.isNaN(date.getTime())) {
    return isoOrHHmm;
  }
  return date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function minutesSince(isoDateTime: string, nowMs: number = Date.now()): number {
  const ts = Date.parse(isoDateTime);
  if (Number.isNaN(ts)) {
    return 0;
  }
  return Math.max(0, Math.floor((nowMs - ts) / 60_000));
}

/**
 * Tạo liên kết chỉ đường Google Maps miễn phí 0đ (không cần Google Maps API key).
 * `lat` = vĩ độ (map_y), `lng` = kinh độ (map_x).
 */
export function buildGoogleMapsDirectionUrl(lat: number, lng: number): string {
  const safeLat = Number(lat.toFixed(6));
  const safeLng = Number(lng.toFixed(6));
  return `https://www.google.com/maps/dir/?api=1&destination=${safeLat},${safeLng}&travelmode=two-wheeler`;
}

/**
 * Che bớt số tài khoản / số điện thoại theo nguyên tắc Privacy-by-Design (Luật 91/2025/QH15).
 */
export function maskSensitiveDigits(raw: string | null | undefined, keepLast = 4): string {
  if (!raw) {
    return "Chưa cập nhật";
  }
  const clean = raw.trim();
  if (clean.length <= keepLast) {
    return "****";
  }
  return `****${clean.slice(-keepLast)}`;
}
