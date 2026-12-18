import { useEffect, useState } from "react";
import type { AiQuotaConfig, UpdateAiQuotaConfigRequest } from "@lhu-mini-mart/shared-types";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Gauge,
  KeyRound,
  Power,
  Save,
  Sparkles,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

interface AiQuotaControlPanelProps {
  readonly config: AiQuotaConfig;
  readonly isSandboxMode: boolean;
  readonly onSave: (payload: UpdateAiQuotaConfigRequest) => Promise<void>;
  readonly onTestConnection: () => Promise<void>;
}

const QUOTA_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  hint: string;
  values: Omit<UpdateAiQuotaConfigRequest, "enabled">;
}> = [
  {
    id: "eco",
    label: "Tiết kiệm",
    hint: "3/phút · 15/ngày · Sàn 150/ngày",
    values: {
      per_minute_per_user: 3,
      per_day_per_user: 15,
      per_minute_global: 15,
      per_day_global: 150,
    },
  },
  {
    id: "standard",
    label: "Tiêu chuẩn",
    hint: "5/phút · 30/ngày · Sàn 500/ngày",
    values: {
      per_minute_per_user: 5,
      per_day_per_user: 30,
      per_minute_global: 30,
      per_day_global: 500,
    },
  },
  {
    id: "peak",
    label: "Cao điểm mùa thi",
    hint: "10/phút · 60/ngày · Sàn 1.500/ngày",
    values: {
      per_minute_per_user: 10,
      per_day_per_user: 60,
      per_minute_global: 60,
      per_day_global: 1500,
    },
  },
];

function clampInt(raw: string, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function AiQuotaControlPanel({
  config,
  isSandboxMode,
  onSave,
  onTestConnection,
}: AiQuotaControlPanelProps) {
  const [form, setForm] = useState<UpdateAiQuotaConfigRequest>({
    enabled: config.enabled,
    per_minute_per_user: config.per_minute_per_user,
    per_day_per_user: config.per_day_per_user,
    per_minute_global: config.per_minute_global,
    per_day_global: config.per_day_global,
  });
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setForm({
      enabled: config.enabled,
      per_minute_per_user: config.per_minute_per_user,
      per_day_per_user: config.per_day_per_user,
      per_minute_global: config.per_minute_global,
      per_day_global: config.per_day_global,
    });
  }, [config]);

  const isDirty =
    form.enabled !== config.enabled ||
    form.per_minute_per_user !== config.per_minute_per_user ||
    form.per_day_per_user !== config.per_day_per_user ||
    form.per_minute_global !== config.per_minute_global ||
    form.per_day_global !== config.per_day_global;

  const minutePct = Math.min(
    100,
    Math.round((config.used_this_minute_global / Math.max(1, config.per_minute_global)) * 100)
  );
  const dayPct = Math.min(
    100,
    Math.round((config.used_today_global / Math.max(1, config.per_day_global)) * 100)
  );

  async function handleSaveClick() {
    if (form.per_day_per_user < form.per_minute_per_user) {
      toast.error("Hạn mức 1 ngày mỗi khách phải lớn hơn hoặc bằng hạn mức 1 phút.");
      return;
    }
    if (form.per_day_global < form.per_minute_global) {
      toast.error("Hạn mức 1 ngày toàn sàn phải lớn hơn hoặc bằng hạn mức 1 phút.");
      return;
    }
    if (form.per_minute_global < form.per_minute_per_user) {
      toast.error("Hạn mức 1 phút toàn sàn phải lớn hơn hoặc bằng hạn mức mỗi khách.");
      return;
    }
    if (form.per_day_global < form.per_day_per_user) {
      toast.error("Hạn mức 1 ngày toàn sàn phải lớn hơn hoặc bằng hạn mức mỗi khách.");
      return;
    }

    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  }

  async function handleTestClick() {
    setTesting(true);
    try {
      await onTestConnection();
    } finally {
      setTesting(false);
    }
  }

  const keyBadge =
    config.key_status === "CONFIGURED_AQ"
      ? {
          style: "border-[#BDE3DD] bg-[#EAF6F4] text-[#175F58]",
          icon: CheckCircle2,
          label: `Khóa Google AQ hợp lệ (${config.key_preview ?? "AQ.****"})`,
        }
      : config.key_status === "INVALID_PREFIX"
        ? {
            style: "border-red-200 bg-red-50 text-red-700",
            icon: AlertTriangle,
            label: "Khóa sai chuẩn (bắt buộc tiền tố AQ., không dùng khóa cũ)",
          }
        : {
            style: "border-amber-200 bg-amber-50 text-amber-800",
            icon: AlertTriangle,
            label: "Chưa cấu hình GEMINI_API_KEY (tiền tố AQ.)",
          };
  const KeyIcon = keyBadge.icon;

  return (
    <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-black text-[#16213E]">
            <Bot className="h-4.5 w-4.5 text-[#D85A2A]" />
            Trợ lý AI Toàn Web &amp; Hạn mức Lượt gọi (1 Phút / 1 Ngày)
          </h2>
          <p className="mt-0.5 text-xs text-[#52607A]">
            Điều chỉnh số lượt gọi AI trực tiếp theo từng thời điểm (có hiệu lực ngay, không cần
            khởi động lại server).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTestClick()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-extrabold text-[#16213E] transition hover:border-[#1F7A72] hover:text-[#1F7A72] disabled:opacity-60"
          >
            <Zap className="h-3.5 w-3.5 text-[#1F7A72]" />
            {testing ? "Đang kiểm tra..." : "Test kết nối AI"}
          </button>

          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition ${
              form.enabled
                ? "bg-[#1F7A72] text-white hover:bg-[#175F58]"
                : "bg-red-600 text-white hover:bg-red-700"
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {form.enabled ? "AI đang BẬT" : "AI đang TẮT"}
          </button>
        </div>
      </div>

      {/* Trạng thái khóa AQ & Model */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-bold ${keyBadge.style}`}
        >
          <KeyIcon className="h-3.5 w-3.5" />
          {keyBadge.label}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D8E2EE] bg-white px-3 py-1 font-mono text-[11px] font-bold text-[#16213E]">
          <Sparkles className="h-3.5 w-3.5 text-[#D85A2A]" />
          Model chính: {config.active_model}
        </span>
        {config.fallback_models.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#D8E2EE] bg-white px-3 py-1 font-mono text-[11px] text-[#52607A]">
            <KeyRound className="h-3 w-3" />
            Dự phòng: {config.fallback_models.join(", ")}
          </span>
        )}
      </div>

      {/* Thanh sử dụng thời gian thực (phút & ngày toàn sàn) */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-[#52607A]">
              <Gauge className="h-3.5 w-3.5 text-[#D85A2A]" />
              Toàn sàn trong phút hiện tại
            </span>
            <span className="font-mono font-black text-[#16213E]">
              {config.used_this_minute_global} / {config.per_minute_global} lượt
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDF3FA]">
            <div
              className={`h-full rounded-full transition-all ${
                minutePct >= 85 ? "bg-red-500" : "bg-[#D85A2A]"
              }`}
              style={{ width: `${minutePct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[#52607A]">
            Tự làm mới bộ đếm phút sau ~{config.minute_reset_after_seconds} giây.
          </p>
        </div>

        <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-[#52607A]">
              <Gauge className="h-3.5 w-3.5 text-[#1F7A72]" />
              Toàn sàn hôm nay (giờ VN)
            </span>
            <span className="font-mono font-black text-[#16213E]">
              {config.used_today_global} / {config.per_day_global} lượt
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDF3FA]">
            <div
              className={`h-full rounded-full transition-all ${
                dayPct >= 85 ? "bg-red-500" : "bg-[#1F7A72]"
              }`}
              style={{ width: `${dayPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[#52607A]">
            Tự đặt lại về 0 vào 00:00 mỗi ngày theo múi giờ Việt Nam (UTC+7).
          </p>
        </div>
      </div>

      {/* Preset nhanh theo thời điểm */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#52607A]">
          Mẫu nhanh:
        </span>
        {QUOTA_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, ...preset.values }))}
            className="rounded-xl border border-[#D8E2EE] bg-white px-3 py-1.5 text-left transition hover:border-[#D85A2A]"
          >
            <div className="text-xs font-extrabold text-[#16213E]">{preset.label}</div>
            <div className="text-[10px] text-[#52607A]">{preset.hint}</div>
          </button>
        ))}
      </div>

      {/* 4 ô chỉnh số trực tiếp */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="rounded-2xl border border-[#D8E2EE] bg-white p-3">
          <span className="block text-[11px] font-extrabold text-[#52607A]">
            Mỗi khách / 1 phút
          </span>
          <input
            type="number"
            min={1}
            max={120}
            value={form.per_minute_per_user}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                per_minute_per_user: clampInt(e.target.value, prev.per_minute_per_user, 1, 120),
              }))
            }
            className="mt-1.5 w-full rounded-xl border border-[#D8E2EE] bg-[#FAF9F5] px-3 py-1.5 font-mono text-sm font-black text-[#16213E] focus:border-[#D85A2A] focus:bg-white focus:outline-none"
          />
          <span className="mt-1 block text-[10px] text-[#8492A6]">Khoảng hợp lệ: 1 – 120</span>
        </label>

        <label className="rounded-2xl border border-[#D8E2EE] bg-white p-3">
          <span className="block text-[11px] font-extrabold text-[#52607A]">
            Mỗi khách / 1 ngày
          </span>
          <input
            type="number"
            min={1}
            max={2000}
            value={form.per_day_per_user}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                per_day_per_user: clampInt(e.target.value, prev.per_day_per_user, 1, 2000),
              }))
            }
            className="mt-1.5 w-full rounded-xl border border-[#D8E2EE] bg-[#FAF9F5] px-3 py-1.5 font-mono text-sm font-black text-[#16213E] focus:border-[#D85A2A] focus:bg-white focus:outline-none"
          />
          <span className="mt-1 block text-[10px] text-[#8492A6]">Khoảng hợp lệ: 1 – 2.000</span>
        </label>

        <label className="rounded-2xl border border-[#D8E2EE] bg-white p-3">
          <span className="block text-[11px] font-extrabold text-[#52607A]">
            Toàn sàn / 1 phút
          </span>
          <input
            type="number"
            min={1}
            max={1000}
            value={form.per_minute_global}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                per_minute_global: clampInt(e.target.value, prev.per_minute_global, 1, 1000),
              }))
            }
            className="mt-1.5 w-full rounded-xl border border-[#D8E2EE] bg-[#FAF9F5] px-3 py-1.5 font-mono text-sm font-black text-[#16213E] focus:border-[#D85A2A] focus:bg-white focus:outline-none"
          />
          <span className="mt-1 block text-[10px] text-[#8492A6]">Khoảng hợp lệ: 1 – 1.000</span>
        </label>

        <label className="rounded-2xl border border-[#D8E2EE] bg-white p-3">
          <span className="block text-[11px] font-extrabold text-[#52607A]">
            Toàn sàn / 1 ngày
          </span>
          <input
            type="number"
            min={1}
            max={50000}
            value={form.per_day_global}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                per_day_global: clampInt(e.target.value, prev.per_day_global, 1, 50000),
              }))
            }
            className="mt-1.5 w-full rounded-xl border border-[#D8E2EE] bg-[#FAF9F5] px-3 py-1.5 font-mono text-sm font-black text-[#16213E] focus:border-[#D85A2A] focus:bg-white focus:outline-none"
          />
          <span className="mt-1 block text-[10px] text-[#8492A6]">Khoảng hợp lệ: 1 – 50.000</span>
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DFD3] pt-3">
        <div className="text-[11px] text-[#52607A]">
          {config.updated_at
            ? `Cập nhật gần nhất: ${new Date(config.updated_at).toLocaleString("vi-VN")}`
            : isSandboxMode
              ? "Chế độ Sandbox: thay đổi áp dụng tạm trên trình duyệt."
              : "Đang dùng hạn mức mặc định từ máy chủ."}
        </div>

        <button
          type="button"
          disabled={saving || !isDirty}
          onClick={() => void handleSaveClick()}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#D85A2A] px-4 text-xs font-extrabold text-white transition hover:bg-[#BF481C] disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Đang lưu..." : "Lưu hạn mức AI"}
        </button>
      </div>
    </section>
  );
}
