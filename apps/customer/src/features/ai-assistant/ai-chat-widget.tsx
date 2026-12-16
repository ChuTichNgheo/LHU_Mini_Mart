"use client";

import { ApiClientError, type AiChatReply } from "@lhu-mini-mart/api-client";
import { Bot, Plus, Send, Sparkles, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useApiClient } from "@/components/api-provider";
import { useCart } from "@/features/cart/cart-context";
import { formatVnd } from "@/features/cart/cart-logic";
import { FALLBACK_PRODUCTS } from "@/features/products/fallback-catalog-data";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  items?: AiChatReply["suggested_items"];
}

const QUICK_PROMPTS = [
  {
    label: "Combo phòng thi",
    text: "Sắp vào phòng thi, gợi ý giúp mình bút viết và nước uống dưới 30k",
    need: "EXAM_ROOM" as const,
  },
  {
    label: "Cứu đói cuối tháng",
    text: "Cuối tháng còn 25k ăn gì no bụng ở LHU?",
    need: "END_OF_MONTH" as const,
  },
  {
    label: "Trời mưa ăn gì",
    text: "Trời mưa gợi ý món giao trạm nhanh quanh cơ sở 3",
    need: "RAINY_DAY" as const,
  },
];

function buildFallbackAiReply(
  query: string,
  needTag?: "EXAM_ROOM" | "END_OF_MONTH" | "RAINY_DAY"
): { text: string; items: AiChatReply["suggested_items"] } {
  const lower = query.toLowerCase();
  if (needTag === "EXAM_ROOM" || lower.includes("thi") || lower.includes("bút")) {
    const picks = [FALLBACK_PRODUCTS[8], FALLBACK_PRODUCTS[9], FALLBACK_PRODUCTS[5]];
    return {
      text: "Gợi ý Combo Phòng Thi gọn nhẹ từ Kho LHU (giao ngay trong đợt 11:30, tổng chỉ 30.000đ):",
      items: picks.map((p) => ({
        product_id: p.id,
        name: p.name,
        base_price: p.base_price,
        source_type: p.source_type,
      })),
    };
  }
  if (needTag === "END_OF_MONTH" || lower.includes("cuối tháng") || lower.includes("25k")) {
    const picks = [FALLBACK_PRODUCTS[2], FALLBACK_PRODUCTS[5]];
    return {
      text: "Combo Cứu đói cuối tháng vừa no vừa mát, tổng 24.000đ giá gốc tại quán:",
      items: picks.map((p) => ({
        product_id: p.id,
        name: p.name,
        base_price: p.base_price,
        source_type: p.source_type,
      })),
    };
  }
  const picks = [FALLBACK_PRODUCTS[0], FALLBACK_PRODUCTS[4]];
  return {
    text: "Gợi ý bữa trưa bán chạy nhất quanh Cơ sở 3 (0% đội giá, nhận tại trạm ngăn A–F):",
    items: picks.map((p) => ({
      product_id: p.id,
      name: p.name,
      base_price: p.base_price,
      source_type: p.source_type,
    })),
  };
}

export function AiChatWidget() {
  const api = useApiClient();
  const { addItem } = useCart();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Chào bạn! Mình là Trợ lý LHU Mini Mart. Hỏi mình món ăn giá gốc, đồ phòng thi hoặc combo tiết kiệm nhé!",
    },
  ]);

  useEffect(() => {
    const onOpenAi = () => setOpen(true);
    window.addEventListener("lhu:open-ai", onOpenAi);
    return () => window.removeEventListener("lhu:open-ai", onOpenAi);
  }, []);

  async function sendQuery(text: string, needTag?: "EXAM_ROOM" | "END_OF_MONTH" | "RAINY_DAY") {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text: trimmed }]);
    setInput("");
    setSending(true);

    try {
      const reply = await api.chatWithAi({
        message: trimmed,
        need_tag: needTag,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: reply.reply,
          items: reply.suggested_items,
        },
      ]);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: "assistant", text: err.message },
        ]);
      } else {
        const fallback = buildFallbackAiReply(trimmed, needTag);
        setMessages((prev) => [
          ...prev,
          {
            id: `sb-${Date.now()}`,
            role: "assistant",
            text: fallback.text,
            items: fallback.items,
          },
        ]);
      }
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendQuery(input);
  }

  return (
    <>
      {/* Hộp chat mở duy nhất qua nút "Hỏi AI" trên thanh Search hoặc Ctrl+K (không che giỏ hàng) */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#16213E]/40 p-3 backdrop-blur-[1px] md:inset-auto md:bottom-6 md:right-5 md:bg-transparent md:p-0 md:backdrop-blur-none">
          <div
            role="dialog"
            aria-label="Trợ lý AI LHU Mini Mart"
            className="flex h-[72dvh] max-h-[520px] w-full max-w-[360px] flex-col overflow-hidden rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] shadow-2xl"
          >
            <div className="flex items-center justify-between bg-[#16213E] px-4 py-3 text-[#FAF9F5]">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#F8B08E]" aria-hidden="true" />
                <span className="font-display text-sm font-extrabold">Trợ lý AI LHU Mart</span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng hộp chat AI"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#C2D1E3] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8F9FA] p-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      m.role === "user"
                        ? "bg-[#1C1E21] text-white"
                        : "border border-[#E5E7EB] bg-white text-[#1C1E21]"
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.items && m.items.length > 0 && (
                    <div className="mt-1.5 w-[92%] space-y-1.5">
                      {m.items.map((item) => {
                        const matchedProduct = FALLBACK_PRODUCTS.find((p) => p.id === item.product_id);
                        return (
                          <div
                            key={item.product_id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <span className="block truncate font-bold text-[#1C1E21]">
                                {item.name}
                              </span>
                              <span className="tabular-nums font-extrabold text-[#D9410B]">
                                {formatVnd(item.base_price)}
                              </span>
                            </div>
                            {matchedProduct && (
                              <button
                                type="button"
                                onClick={() => addItem(matchedProduct, 1)}
                                aria-label={`Thêm ${item.name} vào giỏ`}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FF5A1F] text-white transition hover:bg-[#E04810] active:scale-90"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-t border-[#E5E7EB] bg-white px-3 py-2">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => void sendQuery(qp.text, qp.need)}
                  className="shrink-0 rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 py-1 text-[11px] font-bold text-[#1C1E21] transition hover:border-[#FF5A1F] hover:text-[#D9410B]"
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
                className="flex-1 rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-2 text-xs text-[#1C1E21] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending}
                aria-label="Gửi tin nhắn AI"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FF5A1F] text-white transition hover:bg-[#E04810] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
