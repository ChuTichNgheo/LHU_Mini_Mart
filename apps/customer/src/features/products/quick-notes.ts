const MAX_NOTE_LENGTH = 200;

/**
 * Bật/tắt 1 chip ghi chú nhanh trong danh sách đã chọn.
 */
export function toggleQuickNote(selected: string[], chip: string): string[] {
  const normalized = chip.trim();
  if (!normalized) return selected;
  if (selected.includes(normalized)) {
    return selected.filter((item) => item !== normalized);
  }
  return [...selected, normalized];
}

/**
 * Ghép danh sách chip ghi chú nhanh và ghi chú tự do thành chuỗi sạch <= 200 ký tự.
 */
export function buildCombinedNote(selectedChips: string[], customNote: string): string {
  const parts: string[] = [];
  const seen = new Set<string>();

  for (const chip of selectedChips) {
    const clean = chip.trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      parts.push(clean);
    }
  }

  const cleanCustom = customNote.trim();
  if (cleanCustom && !seen.has(cleanCustom.toLowerCase())) {
    parts.push(cleanCustom);
  }

  return parts.join(" · ").slice(0, MAX_NOTE_LENGTH);
}

/**
 * Lấy danh sách chip mặc định thông minh theo nguồn hàng nếu sản phẩm chưa cấu hình quick_notes.
 */
export function resolveDefaultQuickNotes(
  sourceType: "PARTNER_FOOD" | "LHU_RETAIL" | "STUDENT_SHOP",
  quickNotes?: string[]
): string[] {
  if (quickNotes && quickNotes.length > 0) {
    return quickNotes;
  }
  if (sourceType === "PARTNER_FOOD") {
    return ["Không hành", "Ít cơm", "Thêm ớt", "Nước chấm riêng"];
  }
  if (sourceType === "STUDENT_SHOP") {
    return ["Gói cẩn thận", "Hẹn giao tại sảnh CS3", "Nhắn trước khi giao"];
  }
  return ["Giao kèm túi", "Lấy đồ lạnh nếu có"];
}
