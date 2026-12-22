import { useState, type FormEvent } from "react";
import { PromotionCodeSchema, type Promotion } from "@lhu-mini-mart/shared-types";
import { CheckCircle2, Plus, Tag, ToggleLeft, ToggleRight } from "lucide-react";
import { formatVnd } from "../../lib/format";
import { SANDBOX_PROMOTIONS } from "../../lib/sandbox-data";

export function PromotionsPage() {
  const [promotions, setPromotions] = useState<Promotion[]>(SANDBOX_PROMOTIONS);
  const [newCode, setNewCode] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [discountValue, setDiscountValue] = useState(5_000);
  const [minOrder, setMinOrder] = useState(30_000);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const codeCheck = PromotionCodeSchema.safeParse(newCode);
    if (!codeCheck.success) {
      setError(codeCheck.error.issues[0]?.message ?? "Mã giảm giá chưa hợp lệ.");
      return;
    }
    if (newTitle.trim().length < 3) {
      setError("Vui lòng nhập mô tả chương trình tối thiểu 3 ký tự.");
      return;
    }

    const created: Promotion = {
      id: `aaaa1111-0000-4000-8000-${String(Date.now()).slice(-12)}`,
      code: codeCheck.data,
      title: newTitle.trim(),
      discount_type: "FIXED_VND",
      discount_value: discountValue,
      min_order_vnd: minOrder,
      max_discount_vnd: discountValue,
      scope: "ALL",
      target_category_id: null,
      target_product_id: null,
      require_lhu_verified: true,
      usage_limit_total: 100,
      usage_limit_per_user: 1,
      used_count: 0,
      starts_at: new Date().toISOString(),
      ends_at: "2026-12-31T23:59:59Z",
      is_active: true,
    };

    setPromotions((prev) => [created, ...prev]);
    setNewCode("");
    setNewTitle("");
    setToast(`Đã tạo mã giảm giá sinh viên ${created.code}.`);
    window.setTimeout(() => setToast(null), 3000);
  }

  function handleToggle(id: string) {
    setPromotions((prev) =>
      prev.map((p) => (p.id === id ? { ...p, is_active: !p.is_active } : p))
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h1 className="flex items-center gap-2 text-lg font-bold text-[#111827]">
          <Tag className="h-5 w-5 text-[#0A4396]" />
          Khuyến mãi &amp; Mã giảm giá LHU
        </h1>
        <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
          Thiết lập ưu đãi nội bộ (chỉ áp dụng thành viên LHU xác minh, có giới hạn lượt dùng).
        </p>
      </div>

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-[#0A4396] px-4 py-2.5 text-sm font-semibold text-white"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-5"
      >
        <input
          type="text"
          value={newCode}
          onChange={(e) => setNewCode(e.target.value.toUpperCase())}
          placeholder="Mã (VD: LHU10K)"
          className="h-11 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm font-bold uppercase text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
        />
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Tên chương trình khuyến mãi"
          className="h-11 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none sm:col-span-2"
        />
        <input
          type="number"
          min={1000}
          step={1000}
          value={discountValue}
          onChange={(e) => setDiscountValue(Number(e.target.value))}
          placeholder="Giảm (VNĐ)"
          className="h-11 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0A4396] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          className="touch-ops inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-[#0A4396] px-4 text-sm font-semibold text-white transition hover:bg-[#08357A]"
        >
          <Plus className="h-4 w-4" /> Tạo mã
        </button>
        {error && <div className="text-xs font-semibold text-[#DC2626] sm:col-span-5">{error}</div>}
        <input type="hidden" value={minOrder} onChange={(e) => setMinOrder(Number(e.target.value))} />
      </form>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {promotions.map((p) => (
          <div key={p.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded-lg bg-[#EBF3FF] px-2.5 py-1 font-mono text-sm font-bold text-[#0A4396]">
                  {p.code}
                </span>
                <div className="mt-2 text-sm font-bold text-[#111827]">{p.title}</div>
                <div className="mt-1 text-xs text-[#64748B]">
                  Giảm:{" "}
                  <strong className="font-mono text-[#111827]">
                    {p.discount_type === "PERCENTAGE"
                      ? `${p.discount_value}%`
                      : formatVnd(p.discount_value)}
                  </strong>{" "}
                  · Đơn tối thiểu {formatVnd(p.min_order_vnd)} · Đã dùng {p.used_count}/
                  {p.usage_limit_total ?? "∞"}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleToggle(p.id)}
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  p.is_active
                    ? "border-[#BBF7D0] bg-[#DCFCE7] text-[#16A34A]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                }`}
              >
                {p.is_active ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                {p.is_active ? "Đang bật" : "Đã tắt"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
