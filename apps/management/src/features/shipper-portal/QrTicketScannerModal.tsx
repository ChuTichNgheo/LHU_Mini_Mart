import { Camera, QrCode, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

export interface ParsedBoardingPassQr {
  pickupCode: string;
  verifyPin?: string;
}

/**
 * Parse chuỗi QR từ Boarding Pass của sinh viên (`LHU:B482:1234`) hoặc mã ngắn 4 ký tự (`B482`).
 */
export function parseBoardingPassQr(raw: string): ParsedBoardingPassQr | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;

  const fullMatch = cleaned.match(/^LHU:([A-F]\d{3})(?::(\d{4}))?$/);
  if (fullMatch) {
    return {
      pickupCode: fullMatch[1]!,
      verifyPin: fullMatch[2],
    };
  }

  const codeOnly = cleaned.match(/^([A-F]\d{3})$/);
  if (codeOnly) {
    return { pickupCode: codeOnly[1]! };
  }

  return null;
}

interface QrTicketScannerModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onDetected: (parsed: ParsedBoardingPassQr) => void;
}

type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
};

export function QrTicketScannerModal({ open, onClose, onDetected }: QrTicketScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let stopped = false;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    async function startCamera() {
      setCameraError(null);
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError("Trình duyệt không hỗ trợ camera trực tiếp. Hãy nhập mã 4 ký tự bên dưới.");
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraActive(true);
        }

        const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
          .BarcodeDetector;
        if (Detector) {
          const detector = new Detector({ formats: ["qr_code"] });
          timerId = window.setInterval(async () => {
            if (stopped || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              for (const item of codes) {
                if (!item.rawValue) continue;
                const parsed = parseBoardingPassQr(item.rawValue);
                if (parsed) {
                  onDetected(parsed);
                  onClose();
                  return;
                }
              }
            } catch {
              // Bỏ qua khung hình chưa rõ nét
            }
          }, 400);
        } else {
          setCameraError(
            "Camera đã bật nhưng trình duyệt chưa có BarcodeDetector — nhập nhanh mã B482 bên dưới."
          );
        }
      } catch {
        setCameraError("Chưa cấp quyền camera. Hãy dùng ô nhập nhanh mã B482 bên dưới.");
      }
    }

    void startCamera();

    return () => {
      stopped = true;
      setCameraActive(false);
      if (timerId !== null) window.clearInterval(timerId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, onClose, onDetected]);

  if (!open) return null;

  function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    setManualError(null);
    const parsed = parseBoardingPassQr(manualInput);
    if (!parsed) {
      setManualError("Nhập đúng định dạng B482 hoặc LHU:B482:1234");
      return;
    }
    onDetected(parsed);
    setManualInput("");
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quét QR vé Boarding Pass B482"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#16213E]/65 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-3xl border border-[#D8E2EE] bg-[#FAF9F5] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#D8E2EE] bg-[#16213E] px-4 py-3.5 text-[#FAF9F5]">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <QrCode className="h-4 w-4 text-[#F8B08E]" />
            Quét QR vé Boarding Pass B482
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng camera quét QR"
            className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 p-4">
          <div className="relative overflow-hidden rounded-2xl bg-[#0F172A]">
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-[4/3] w-full object-cover"
            />
            {cameraActive && (
              <div
                className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-dashed border-[#D85A2A]"
                aria-hidden="true"
              />
            )}
            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-xs font-semibold text-[#A6B6D4]">
                <Camera className="h-7 w-7 text-[#F8B08E]" />
                <span>{cameraError ?? "Đang bật camera sau..."}</span>
              </div>
            )}
          </div>

          {cameraError && cameraActive && (
            <p className="rounded-xl border border-[#F6DCA8] bg-[#FEF6E7] px-3 py-2 text-[11px] font-bold text-[#9A5E0A]">
              {cameraError}
            </p>
          )}

          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#52607A]">
              Hoặc nhập nhanh mã vé / chuỗi QR (1 tay)
            </label>
            <div className="flex gap-2">
              <input
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="VD: B482 hoặc LHU:B482:4821"
                className="h-11 flex-1 rounded-xl border border-[#D8E2EE] bg-white px-3 font-mono text-sm font-bold uppercase text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#D85A2A] px-4 text-xs font-extrabold text-white hover:bg-[#BF481C]"
              >
                <Search className="h-4 w-4" />
                Khớp vé
              </button>
            </div>
            {manualError && <p className="text-xs font-bold text-red-700">{manualError}</p>}
          </form>
        </div>
      </div>
    </div>
  );
}
