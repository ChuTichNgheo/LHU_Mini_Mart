/**
 * Bộ tổng hợp âm báo Web Audio API (0KB file MP3, hoạt động tốt trên điện thoại Quán & Shipper).
 */

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function playToneSequence(notes: ReadonlyArray<{ freq: number; start: number; duration: number; gain: number }>) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(n.freq, now + n.start);
    amp.gain.setValueAtTime(0.001, now + n.start);
    amp.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.duration + 0.02);
  }
}

/** Chuông 2 nốt ấm rõ ràng cho Quán đối tác khi có đơn mới. */
export function playNewOrderChime() {
  playToneSequence([
    { freq: 659.25, start: 0, duration: 0.18, gain: 0.25 }, // E5
    { freq: 880.0, start: 0.16, duration: 0.28, gain: 0.28 }, // A5
  ]);
}

/** Tiếng ping cao gọn gàng cho Shipper khi quán bấm "Đã đóng túi xong". */
export function playVendorReadyPing() {
  playToneSequence([
    { freq: 1046.5, start: 0, duration: 0.14, gain: 0.22 }, // C6
    { freq: 1318.5, start: 0.12, duration: 0.2, gain: 0.24 }, // E6
  ]);
}

/** Âm cảnh báo SLA đỏ cho Admin Command Center. */
export function playSlaAlertTone() {
  playToneSequence([
    { freq: 523.25, start: 0, duration: 0.14, gain: 0.2 },
    { freq: 440.0, start: 0.16, duration: 0.22, gain: 0.2 },
  ]);
}
