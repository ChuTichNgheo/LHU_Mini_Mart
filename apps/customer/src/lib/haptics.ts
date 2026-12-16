/**
 * Micro-haptics nhẹ chuẩn Mobile App 2026 (an toàn trên mọi trình duyệt).
 */
export function triggerHaptic(type: "tap" | "success" | "warning" = "tap"): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  if (typeof navigator.vibrate !== "function") return;

  try {
    switch (type) {
      case "success":
        navigator.vibrate([12, 24, 14]);
        break;
      case "warning":
        navigator.vibrate([20, 30, 20]);
        break;
      default:
        navigator.vibrate(10);
        break;
    }
  } catch {
    // Bỏ qua trên thiết bị/trình duyệt không hỗ trợ rung
  }
}
