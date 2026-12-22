"use client";

import { ApiClientError, type AiChatReply } from "@lhu-mini-mart/api-client";
import type { Product, ProductSourceType } from "@lhu-mini-mart/shared-types";
import { MessageCircle, Plus, Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { getApiBaseUrl, readStoredAccessToken, useApiClient } from "@/components/api-provider";
import { useCart } from "@/features/cart/cart-context";
import { formatVnd } from "@/features/cart/cart-logic";
import { useFeatureFlags } from "@/features/config/feature-flags-context";
import { FB_CONTACT_URL, ZALO_CONTACT_URL } from "@/features/contact/contact-links";
import { FALLBACK_PRODUCTS } from "@/features/products/fallback-catalog-data";

const CHAT_REQUEST_TIMEOUT_MS = 18_000;

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  items?: AiChatReply["suggested_items"];
}

const QUICK_PROMPTS = [
  {
    label: "Trưa nay ăn gì",
    text: "Trưa nắng nóng ở LHU có món ăn hay nước uống nào ngon mát gợi ý giúp mình?",
    need: "LUNCH" as const,
  },
  {
    label: "Combo phòng thi",
    text: "Sắp vào phòng thi, gợi ý giúp mình bút viết và nước uống dưới 30k",
    need: "EXAM_ROOM" as const,
  },
  {
    label: "Phí ship & Trạm",
    text: "Phí giao hàng theo đợt về Trạm Ngăn A–F tính như thế nào và nhận hàng ra sao?",
  },
];

function toCartProduct(
  item: AiChatReply["suggested_items"][number],
  liveProducts: Product[]
): Product {
  const matchedLive = liveProducts.find((p) => p.id === item.product_id);
  if (matchedLive) return matchedLive;
  const matchedFallback = FALLBACK_PRODUCTS.find((p) => p.id === item.product_id);
  if (matchedFallback) return matchedFallback;

  const validSource: ProductSourceType =
    item.source_type === "PARTNER_FOOD" ||
    item.source_type === "LHU_RETAIL" ||
    item.source_type === "STUDENT_SHOP"
      ? item.source_type
      : "LHU_RETAIL";

  return {
    id: item.product_id,
    vendor_id: "22222222-2222-4222-8222-222222222203",
    category_id: "33333333-3333-4333-8333-333333333301",
    source_type: validSource,
    sku: null,
    name: item.name,
    description: null,
    base_price: item.base_price,
    capacity_units: 1,
    image_url: null,
    is_active: true,
  };
}

export function AiChatWidget() {
  const api = useApiClient();
  const { flags } = useFeatureFlags();
  const { addItem, totals } = useCart();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [liveProducts, setLiveProducts] = useState<Product[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Chào bạn! Mình là Trợ lý AI LHU Mini Mart. Bạn cần gợi ý món ăn giá gốc, đồ phòng thi hay thông tin Trạm Ngăn A–F cứ hỏi nhé!",
    },
  ]);

  useEffect(() => {
    if (!flags.enable_ai_assistant) {
      setOpen(false);
      return;
    }
    const onOpenAi = () => setOpen(true);
    window.addEventListener("lhu:open-ai", onOpenAi);
    return () => window.removeEventListener("lhu:open-ai", onOpenAi);
  }, [flags.enable_ai_assistant]);

  useEffect(() => {
    if (!open || !flags.enable_ai_assistant || liveProducts.length > 0) return;
    let active = true;
    void api
      .listProducts()
      .then((list) => {
        if (active && list.length > 0) setLiveProducts(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api, open, flags.enable_ai_assistant, liveProducts.length]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
    };
  }, []);

  async function sendQuery(
    text: string,
    needTag?: "EXAM_ROOM" | "END_OF_MONTH" | "RAINY_DAY" | "LUNCH" | "STUDY_GROUP"
  ) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const history = messages
      .filter((m) => m.id !== "welcome")
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 580) }));

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text: trimmed }]);
    setInput("");
    setSending(true);

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, CHAT_REQUEST_TIMEOUT_MS);

    try {
      const headers = new Headers({
        Accept: "application/json",
        "Content-Type": "application/json",
      });
      const token = readStoredAccessToken();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      const response = await fetch(`${getApiBaseUrl().replace(/\/+$/, "")}/api/v1/ai/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: trimmed,
          need_tag: needTag,
          history,
        }),
        signal: controller.signal,
        cache: "no-store",
      });

      let payload: { data?: AiChatReply; code?: string; message?: string } | null = null;
      try {
        payload = (await response.json()) as {
          data?: AiChatReply;
          code?: string;
          message?: string;
        };
      } catch {
        payload = null;
      }

      if (!response.ok) {
        throw new ApiClientError(response.status, {
          code: payload?.code ?? "HTTP_ERROR",
          message:
            payload?.message ??
            (response.status === 429
              ? "Bạn thao tác quá nhanh, vui lòng đợi vài giây rồi nhắn lại nhé."
              : response.status === 503
                ? "Trợ lý AI đang tạm nghỉ. Bạn vẫn có thể xem thực đơn và đặt hàng bình thường."
                : "Trợ lý AI tạm bận nên chưa trả lời kịp. Vui lòng thử lại sau vài giây."),
        });
      }

      const reply = payload?.data;
      if (!reply || typeof reply.reply !== "string" || !reply.reply.trim()) {
        throw new Error("EMPTY_REPLY");
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: reply.reply,
          items: reply.suggested_items ?? [],
        },
      ]);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setMessages((prev) => [
          ...prev,
          {
            id: `to-${Date.now()}`,
            role: "assistant",
            text: "Trợ lý AI phản hồi chậm quá 18 giây nên đã tự dừng để tránh treo. Bạn thử nhắn lại nhé!",
          },
        ]);
      } else if (err instanceof ApiClientError) {
        if (err.status === 429) toast.warning(err.message);
        setMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: "assistant", text: err.message },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `off-${Date.now()}`,
            role: "assistant",
            text: "Không kết nối được tới Trợ lý AI lúc này. Vui lòng thử lại sau vài giây.",
          },
        ]);
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendQuery(input);
  }

  if (!open || !flags.enable_ai_assistant) {
    return (
      <div
        aria-label="Hỗ trợ nhanh LHU Mini Mart"
        className={`fixed right-3.5 z-30 flex flex-col items-end gap-2 lg:bottom-6 lg:right-5 ${
          totals.itemsCount > 0 ? "bottom-[136px]" : "bottom-[76px]"
        }`}
      >
        <a
          href={ZALO_CONTACT_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat Zalo LHU Mini Mart"
          title="Chat Zalo LHU Mini Mart"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#0068FF] px-3 text-xs font-bold text-white shadow-md transition hover:bg-[#0055D4] active:scale-95"
        >
          <MessageCircle className="h-4 w-4 shrink-0" strokeWidth={2.1} aria-hidden="true" />
          <span>Zalo</span>
        </a>

        <a
          href={FB_CONTACT_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Fanpage Facebook LHU Mini Mart"
          title="Fanpage Facebook LHU Mini Mart"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#1877F2] px-3 text-xs font-bold text-white shadow-md transition hover:bg-[#1464CC] active:scale-95"
        >
          <span
            aria-hidden="true"
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-black leading-none text-[#1877F2]"
          >
            f
          </span>
          <span className="hidden sm:inline">Facebook</span>
        </a>

        {flags.enable_ai_assistant && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Mở Trợ lý AI LHU Mini Mart"
            title="Trợ lý AI LHU Mini Mart"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#0A4396] px-3.5 text-xs font-semibold text-white shadow-lg transition hover:bg-[#08357A] active:scale-95"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[#FFD600]" strokeWidth={2} aria-hidden="true" />
            <span>Trợ lý AI</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/40 p-3 backdrop-blur-[1px] md:inset-auto md:bottom-6 md:right-5 md:bg-transparent md:p-0 md:backdrop-blur-none">
      <div
        role="dialog"
        aria-label="Trợ lý AI LHU Mini Mart"
        className="flex h-[72dvh] max-h-[520px] w-full max-w-[360px] flex-col overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between bg-[#0A4396] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#FFD600]" aria-hidden="true" />
            <span className="text-sm font-bold">Trợ lý AI LHU Mini Mart</span>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Đóng hộp chat AI"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[#F5F7FA] p-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                  m.role === "user"
                    ? "bg-[#0A4396] text-white"
                    : "border border-[#E5E7EB] bg-white text-[#111827]"
                }`}
              >
                {m.text}
              </div>
              {m.items && m.items.length > 0 && (
                <div className="mt-1.5 w-[92%] space-y-1.5">
                  {m.items.map((item) => (
                    <div
                      key={item.product_id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="block truncate font-semibold text-[#111827]">
                          {item.name}
                        </span>
                        <span className="tabular-nums font-bold text-[#0A4396]">
                          {formatVnd(item.base_price)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const product = toCartProduct(item, liveProducts);
                          addItem(product, 1);
                          toast.success(`Đã thêm ${item.name} vào giỏ`);
                        }}
                        aria-label={`Thêm ${item.name} vào giỏ`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFD600] text-[#111827] transition hover:bg-[#F2C900] active:scale-90"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex items-start">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs text-[#64748B]">
                Trợ lý AI đang trả lời...
              </div>
            </div>
          )}
        </div>

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-t border-[#E5E7EB] bg-white px-3 py-2">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp.label}
              type="button"
              disabled={sending}
              onClick={() => void sendQuery(qp.text, qp.need)}
              className="shrink-0 rounded-full border border-[#E5E7EB] bg-[#F5F7FA] px-2.5 py-1 text-[11px] font-medium text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396] disabled:opacity-50"
            >
              {qp.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-[#E5E7EB] bg-white p-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi món ăn, đồ dùng..."
            className="flex-1 rounded-full border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 py-2 text-xs text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Gửi tin nhắn AI"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0A4396] text-white transition hover:bg-[#08357A] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
