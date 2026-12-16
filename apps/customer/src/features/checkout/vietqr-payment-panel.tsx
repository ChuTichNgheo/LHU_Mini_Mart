"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type { Order, OrderVietQr, PickupTicket } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import {
  ArrowSquareOut,
  CheckCircle,
  ClockCountdown,
  Copy,
  DownloadSimple,
  QrCode,
  ShieldCheck,
  Sparkle,
  WarningCircle,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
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
    const colors = ["#D85A2A", "#16213E", "#1F7A72", "#D98A1F", "#FAF9F5"];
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
    toast.success(`Đã nhận thanh toán đơn #${order.short_code}! Đang mở thẻ nhận hàng...`);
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

  // 1. Nạp thông tin VietQR động chuẩn Napas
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

  // 2. Đồng hồ đếm ngược giữ suất 10 phút
  useEffect(() => {
    if (verified || remainingSec <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verified, remainingSec]);

  // 3. Kết nối SSE realtime (dùng fetch ReadableStream để gửi Bearer token an toàn) + polling dự phòng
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
        // Fallback sang polling bên dưới nếu trình duyệt hoặc proxy ngắt stream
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
      <div className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6 text-center">
        <div className="mx-auto h-52 w-52 animate-pulse rounded-2xl bg-[#EDF3FA]" />
        <p className="mt-3 text-xs font-semibold text-[#52607A]">
          Đang khởi tạo mã VietQR Napas động cho đơn #{order.short_code}...
        </p>
      </div>
    );
  }

  if (errorMsg || !qrData) {
    return (
      <div className="rounded-3xl border border-[#F8CFC3] bg-[#FFF2EE] p-5 text-sm font-semibold text-[#B84C32]">
        <div className="flex items-center gap-2">
          <WarningCircle size={20} weight="duotone" aria-hidden="true" />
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
      className="clay-surface overflow-hidden rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5]"
    >
      {/* Thanh trạng thái & đếm ngược 10 phút */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs font-extrabold sm:px-5 ${
          verified
            ? "bg-[#1F7A72] text-white"
            : isExpired
              ? "bg-[#B84C32] text-white"
              : isUrgent
                ? "bg-[#D85A2A] text-white"
                : "bg-[#16213E] text-[#FAF9F5]"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          {verified ? (
            <>
              <CheckCircle size={16} weight="fill" aria-hidden="true" />
              Đã xác nhận tiền về tự động!
            </>
          ) : (
            <>
              <QrCode size={16} weight="duotone" aria-hidden="true" />
              VietQR 24/7 · {sseConnected ? "Đang lắng nghe realtime" : "Tự động đối soát"}
            </>
          )}
        </span>

        {!verified && (
          <span className="font-mono-code inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-extrabold">
            <ClockCountdown size={14} weight="fill" aria-hidden="true" />
            {isExpired ? "Hết hạn giữ suất" : `Giữ suất ${formatCountdown(remainingSec)}`}
          </span>
        )}
      </div>

      <div className="grid gap-5 p-4 sm:grid-cols-12 sm:p-5">
        {/* Cột ảnh QR */}
        <div className="flex flex-col items-center sm:col-span-5">
          <div className="relative overflow-hidden rounded-2xl border border-[#D8E2EE] bg-white p-3 shadow-xs">
            <img
              src={qrData.qr_image_url}
              alt={`Mã VietQR thanh toán đơn #${qrData.short_code}`}
              className={`h-52 w-52 object-contain ${isExpired ? "opacity-30 grayscale" : ""}`}
            />
            {isExpired && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#16213E]/60 p-3 text-center text-xs font-extrabold text-white">
                Mã QR đã hết hạn giữ suất 10 phút
              </div>
            )}
          </div>

          <div className="mt-3 grid w-full grid-cols-2 gap-2">
            <button
              type="button"
              disabled={downloading || isExpired}
              onClick={handleSaveQr}
              className="touch-target inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-bold text-[#16213E] transition hover:border-[#16213E] disabled:opacity-50"
            >
              <DownloadSimple size={15} weight="duotone" className="text-[#D85A2A]" />
              {downloading ? "Đang lưu..." : "Lưu ảnh QR"}
            </button>

            <a
              href={qrData.deeplink_url}
              target="_blank"
              rel="noopener noreferrer"
              className={`touch-target inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#D85A2A] px-3 text-xs font-extrabold text-white transition hover:bg-[#BF481C] ${
                isExpired ? "pointer-events-none opacity-50" : ""
              }`}
            >
              <ArrowSquareOut size={15} weight="bold" />
              Mở App NH
            </a>
          </div>
        </div>

        {/* Cột thông tin chuyển khoản 1 chạm */}
        <div className="flex flex-col justify-between space-y-3 sm:col-span-7">
          <div className="space-y-2 rounded-2xl border border-[#D8E2EE] bg-white p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 border-b border-[#EDF3FA] pb-2">
              <span className="text-[#52607A]">Ngân hàng</span>
              <span className="font-extrabold text-[#16213E]">
                {qrData.bank_code} · {qrData.account_name}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-[#EDF3FA] pb-2">
              <div>
                <span className="block text-[11px] text-[#52607A]">Số tài khoản</span>
                <span className="font-mono-code text-sm font-extrabold text-[#16213E]">
                  {qrData.account_no}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("số tài khoản", qrData.account_no)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D8E2EE] bg-[#FAF9F5] px-2.5 text-[11px] font-bold text-[#16213E] hover:border-[#16213E]"
              >
                <Copy size={13} weight="duotone" />
                Copy
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-[#EDF3FA] pb-2">
              <div>
                <span className="block text-[11px] text-[#52607A]">Số tiền chính xác</span>
                <span className="font-mono-code text-base font-black text-[#D85A2A]">
                  <NumberFlow value={qrData.amount} />đ
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("số tiền", String(qrData.amount))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D8E2EE] bg-[#FAF9F5] px-2.5 text-[11px] font-bold text-[#16213E] hover:border-[#16213E]"
              >
                <Copy size={13} weight="duotone" />
                Copy
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="block text-[11px] text-[#52607A]">
                  Nội dung chuyển khoản (bắt buộc giữ nguyên)
                </span>
                <code className="font-mono-code mt-0.5 inline-block rounded-md bg-[#FFF1EB] px-2 py-0.5 text-sm font-black text-[#B84217]">
                  {qrData.transfer_content}
                </code>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("nội dung CK", qrData.transfer_content)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#F5C6B3] bg-[#FFF1EB] px-2.5 text-[11px] font-extrabold text-[#B84217] hover:bg-[#D85A2A] hover:text-white"
              >
                <Copy size={13} weight="bold" />
                Copy
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-2xl border border-[#BDE3DD] bg-[#EAF6F4] p-3 text-[11px] leading-relaxed text-[#175F58]">
            <ShieldCheck size={16} weight="duotone" className="mt-0.5 shrink-0" />
            <span>
              Chuyển đúng <strong className="font-mono-code">{formatVnd(qrData.amount)}</strong> và
              nội dung <strong className="font-mono-code">{qrData.transfer_content}</strong>. Hệ
              thống tự xác nhận trong <strong>2–5 giây</strong> và mở ngay thẻ{" "}
              <strong>Boarding Pass</strong>!
            </span>
          </div>

          {verified && (
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1F7A72]">
              <Sparkle size={15} weight="fill" aria-hidden="true" />
              Thanh toán hoàn tất — Boarding Pass của bạn đã sẵn sàng!
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
