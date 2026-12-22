"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type { Order, OrderVietQr, PickupTicket } from "@lhu-mini-mart/shared-types";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
import { VndFlow } from "@/components/vnd-flow";
import { formatVnd } from "@/features/cart/cart-logic";
import { triggerHaptic } from "@/lib/haptics";

interface VietQrPaymentPanelProps {
  order: Order;
  onPaymentVerified: (ticket: PickupTicket | null) => void;
}

function formatCountdown(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

async function fireCelebrationConfetti() {
  try {
    const mod = await import("canvas-confetti");
    const confetti = mod.default;
    const colors = ["#0A4396", "#2563EB", "#FFD600", "#10B981", "#EBF3FF"];
    confetti({ particleCount: 70, spread: 68, origin: { x: 0.25, y: 0.65 }, colors });
    confetti({ particleCount: 70, spread: 68, origin: { x: 0.75, y: 0.65 }, colors });
  } catch {
    // Bỏ qua nếu môi trường không hỗ trợ canvas
  }
}

export function VietQrPaymentPanel({ order, onPaymentVerified }: VietQrPaymentPanelProps) {
  const api = useApiClient();
  const [qrData, setQrData] = useState<OrderVietQr | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(600);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [verified, setVerified] = useState(order.payment_status === "PAID");
  const [downloading, setDownloading] = useState(false);

  const verifiedOnceRef = useRef(false);

  const handleVerified = useCallback(async () => {
    if (verifiedOnceRef.current) return;
    verifiedOnceRef.current = true;
    setVerified(true);
    triggerHaptic("success");
    toast.success(`Đã nhận thanh toán đơn #${order.short_code}!`);
    void fireCelebrationConfetti();

    let ticket: PickupTicket | null = null;
    if (order.delivery_mode !== "CAMPUS_MEETUP" && order.station_id) {
      try {
        ticket = await api.getOrderPickupTicket(order.id);
      } catch {
        // Đơn chưa có trạm hoặc chờ shipper cấp
      }
    }
    onPaymentVerified(ticket);
  }, [api, onPaymentVerified, order.delivery_mode, order.id, order.short_code, order.station_id]);

  useEffect(() => {
    let active = true;
    async function loadQr() {
      try {
        const data = await api.getOrderVietQr(order.id);
        if (!active) return;
        setQrData(data);
        setRemainingSec(data.remaining_seconds > 0 ? data.remaining_seconds : 600);
        if (data.payment_status === "PAID") {
          void handleVerified();
        }
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof ApiClientError
            ? err.message
            : "Không tải được mã VietQR. Vui lòng thử lại."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadQr();
    return () => {
      active = false;
    };
  }, [api, handleVerified, order.id]);

  useEffect(() => {
    if (verified || remainingSec <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verified, remainingSec]);

  useEffect(() => {
    if (verified) return;
    const controller = new AbortController();
    let closed = false;

    async function connectSse() {
      const token = api.getAccessTokenValue();
      const url = api.getOrderPaymentStreamUrl(order.id);
      try {
        const res = await fetch(url, {
          method: "GET",
          headers: {
            Accept: "text/event-stream",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) return;
        setSseConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!closed) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            if (frame.includes("PAYMENT_VERIFIED") || frame.includes('"PAID"')) {
              void handleVerified();
              return;
            }
          }
        }
      } catch {
        // Fallback sang polling bên dưới
      } finally {
        if (!closed) setSseConnected(false);
      }
    }

    void connectSse();

    const pollTimer = window.setInterval(async () => {
      if (verifiedOnceRef.current) return;
      try {
        const latest = await api.getOrderVietQr(order.id);
        if (latest.payment_status === "PAID") {
          void handleVerified();
        } else if (latest.remaining_seconds >= 0) {
          setRemainingSec(latest.remaining_seconds);
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời
      }
    }, 6000);

    return () => {
      closed = true;
      controller.abort();
      window.clearInterval(pollTimer);
    };
  }, [api, handleVerified, order.id, verified]);

  async function handleCopy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      triggerHaptic("tap");
      toast.success(`Đã sao chép ${label}`);
    } catch {
      toast.error("Trình duyệt không cho phép sao chép tự động");
    }
  }

  async function handleSaveQr() {
    if (!qrData) return;
    setDownloading(true);
    try {
      const res = await fetch(qrData.qr_image_url);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = `VietQR-LHUMart-${qrData.short_code}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      triggerHaptic("success");
      toast.success("Đã lưu ảnh mã VietQR vào máy");
    } catch {
      window.open(qrData.qr_image_url, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center">
        <div className="mx-auto h-52 w-52 animate-pulse rounded-2xl bg-[#F5F7FA]" />
        <p className="mt-3 text-xs font-medium text-[#64748B]">
          Đang khởi tạo mã VietQR Napas cho đơn #{order.short_code}...
        </p>
      </div>
    );
  }

  if (errorMsg || !qrData) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-medium text-rose-700">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
          <span>{errorMsg ?? "Không lấy được thông tin VietQR"}</span>
        </div>
      </div>
    );
  }

  const isExpired = !verified && remainingSec === 0;
  const isUrgent = !verified && remainingSec > 0 && remainingSec <= 120;

  return (
    <section
      aria-label="Thanh toán VietQR Napas"
      className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white"
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs font-semibold sm:px-5 ${
          verified
            ? "bg-emerald-600 text-white"
            : isExpired
              ? "bg-rose-600 text-white"
              : isUrgent
                ? "bg-amber-600 text-white"
                : "bg-[#0A4396] text-white"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          {verified ? (
            <>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Đã xác nhận thanh toán tự động
            </>
          ) : (
            <>
              <QrCode className="h-4 w-4" aria-hidden="true" />
              VietQR 24/7 · {sseConnected ? "Đang lắng nghe realtime" : "Tự động đối soát"}
            </>
          )}
        </span>

        {!verified && (
          <span className="tabular-nums inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {isExpired ? "Hết hạn giữ suất" : `Giữ suất ${formatCountdown(remainingSec)}`}
          </span>
        )}
      </div>

      <div className="grid gap-5 p-4 sm:grid-cols-12 sm:p-5">
        <div className="flex flex-col items-center sm:col-span-5">
          <div className="relative overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-3">
            <img
              src={qrData.qr_image_url}
              alt={`Mã VietQR thanh toán đơn #${qrData.short_code}`}
              className={`h-52 w-52 object-contain ${isExpired ? "opacity-30 grayscale" : ""}`}
            />
            {isExpired && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#111827]/65 p-3 text-center text-xs font-bold text-white">
                Mã QR đã hết hạn giữ suất 10 phút
              </div>
            )}
          </div>

          <div className="mt-3 grid w-full grid-cols-2 gap-2">
            <button
              type="button"
              disabled={downloading || isExpired}
              onClick={handleSaveQr}
              className="touch-target inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#0A4396]" />
              {downloading ? "Đang lưu..." : "Lưu ảnh QR"}
            </button>

            <a
              href={qrData.deeplink_url}
              target="_blank"
              rel="noopener noreferrer"
              className={`touch-target inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0A4396] px-3 text-xs font-semibold text-white transition hover:bg-[#08357A] ${
                isExpired ? "pointer-events-none opacity-50" : ""
              }`}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Mở App NH
            </a>
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-3 sm:col-span-7">
          <div className="space-y-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
              <span className="text-[#64748B]">Ngân hàng</span>
              <span className="font-bold text-[#111827]">
                {qrData.bank_code} · {qrData.account_name}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
              <div>
                <span className="block text-[11px] text-[#64748B]">Số tài khoản</span>
                <span className="tabular-nums text-sm font-bold text-[#111827]">
                  {qrData.account_no}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("số tài khoản", qrData.account_no)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#111827] hover:border-[#0A4396]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
              <div>
                <span className="block text-[11px] text-[#64748B]">Số tiền chính xác</span>
                <span className="tabular-nums text-base font-bold text-[#0A4396]">
                  <VndFlow value={qrData.amount} />
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("số tiền", String(qrData.amount))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11px] font-semibold text-[#111827] hover:border-[#0A4396]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="block text-[11px] text-[#64748B]">
                  Nội dung chuyển khoản (giữ nguyên)
                </span>
                <span className="tabular-nums mt-0.5 inline-block rounded-md bg-[#EBF3FF] px-2 py-0.5 text-sm font-bold text-[#0A4396]">
                  {qrData.transfer_content}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("nội dung CK", qrData.transfer_content)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0A4396] px-2.5 text-[11px] font-semibold text-white hover:bg-[#08357A]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#BFDBFE] bg-[#EBF3FF] p-3 text-[11px] leading-relaxed text-[#0A4396]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Chuyển đúng <strong className="tabular-nums">{formatVnd(qrData.amount)}</strong> và
              nội dung <strong className="tabular-nums">{qrData.transfer_content}</strong>. Hệ
              thống tự xác nhận sau <strong>2–5 giây</strong> và mở phiếu nhận hàng ngay lập tức.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
