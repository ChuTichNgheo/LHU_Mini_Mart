import { useEffect, useState } from "react";
import type {
  AiConnectionTestResult,
  AiQuotaConfig,
  UpdateAiQuotaConfigRequest,
} from "@lhu-mini-mart/shared-types";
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
  readonly isLocalPreview: boolean;
  readonly lastTestResult?: AiConnectionTestResult | null;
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
  isLocalPreview,
  lastTestResult,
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
          style: "border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D]",
          icon: CheckCircle2,
          label: `Khóa Google Gemini hợp lệ (${config.key_preview ?? "AIza/AQ.****"})`,
        }
      : config.key_status === "INVALID_PREFIX"
        ? {
            style: "border-[#FCA5A5] bg-[#FEF2F2] text-[#DC2626]",
            icon: AlertTriangle,
            label: "Khóa sai chuẩn (chấp nhận AIza... hoặc AQ.)",
          }
        : {
            style: "border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]",
            icon: AlertTriangle,
            label: "Chưa cấu hình GEMINI_API_KEY (AIza... hoặc AQ.)",
          };
  const KeyIcon = keyBadge.icon;

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#111827]">
            <Bot className="h-4.5 w-4.5 text-[#0A4396]" />
            Trợ lý AI &amp; Hạn mức Lượt gọi (1 Phút / 1 Ngày)
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Điều chỉnh số lượt gọi AI trực tiếp theo từng thời điểm (có hiệu lực ngay).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTestClick()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396] disabled:opacity-60"
          >
            <Zap className="h-3.5 w-3.5 text-[#0A4396]" />
            {testing ? "Đang kiểm tra..." : "Test kết nối AI"}
          </button>

          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              form.enabled
                ? "bg-[#16A34A] text-white hover:bg-[#15803D]"
                : "bg-[#DC2626] text-white hover:bg-[#B91C1C]"
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {form.enabled ? "AI đang BẬT" : "AI đang TẮT"}
          </button>
        </div>
      </div>

      {/* Trạng thái khóa Gemini & Model */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold ${keyBadge.style}`}
        >
          <KeyIcon className="h-3.5 w-3.5" />
          {keyBadge.label}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-mono text-[11px] font-semibold text-[#111827]">
          <Sparkles className="h-3.5 w-3.5 text-[#0A4396]" />
          Model chính: {config.active_model}
        </span>
        {config.fallback_models.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-mono text-[11px] text-[#64748B]">
            <KeyRound className="h-3 w-3" />
            Dự phòng: {config.fallback_models.join(", ")}
          </span>
        )}
      </div>

      {/* Kết quả Test kết nối AI thật */}
      {lastTestResult && (
        <div
          role="status"
          className={`mt-3 flex flex-wrap items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            lastTestResult.ok
              ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
              : "border-[#FCA5A5] bg-[#FEF2F2] text-[#DC2626]"
          }`}
        >
          <div className="flex items-start gap-2">
            {lastTestResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <div className="font-semibold">
                {lastTestResult.ok ? "Kết nối AI thành công" : "Kết nối AI thất bại"}
              </div>
              <div className="mt-0.5 font-normal">{lastTestResult.detail}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            {lastTestResult.model_used && (
              <span className="rounded-md bg-white/80 px-2 py-0.5 font-semibold ring-1 ring-current/20">
                {lastTestResult.model_used}
              </span>
            )}
            {lastTestResult.latency_ms != null && (
              <span className="rounded-md bg-white/80 px-2 py-0.5 font-semibold tabular-nums ring-1 ring-current/20">
                {lastTestResult.latency_ms}ms
              </span>
            )}
          </div>
        </div>
      )}

      {/* Thanh sử dụng thời gian thực */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#64748B]">
              <Gauge className="h-3.5 w-3.5 text-[#0A4396]" />
              Toàn sàn trong phút hiện tại
            </span>
            <span className="font-mono font-bold text-[#111827] tabular-nums">
              {config.used_this_minute_global} / {config.per_minute_global} lượt
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className={`h-full rounded-full transition-all ${
                minutePct >= 85 ? "bg-[#DC2626]" : "bg-[#0A4396]"
              }`}
              style={{ width: `${minutePct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[#64748B]">
            Tự làm mới bộ đếm phút sau ~{config.minute_reset_after_seconds} giây.
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#64748B]">
              <Gauge className="h-3.5 w-3.5 text-[#16A34A]" />
              Toàn sàn hôm nay (UTC+7)
            </span>
            <span className="font-mono font-bold text-[#111827] tabular-nums">
              {config.used_today_global} / {config.per_day_global} lượt
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className={`h-full rounded-full transition-all ${
                dayPct >= 85 ? "bg-[#DC2626]" : "bg-[#16A34A]"
              }`}
              style={{ width: `${dayPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[#64748B]">
            Tự đặt lại về 0 vào 00:00 mỗi ngày theo giờ Việt Nam.
          </p>
        </div>
      </div>

      {/* Preset nhanh */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
          Mẫu nhanh:
        </span>
        {QUOTA_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, ...preset.values }))}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-left transition hover:border-[#0A4396] hover:bg-[#EBF3FF]"
          >
            <div className="text-xs font-semibold text-[#111827]">{preset.label}</div>
            <div className="text-[10px] text-[#64748B]">{preset.hint}</div>
          </button>
        ))}
      </div>

      {/* 4 ô chỉnh số trực tiếp */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Mỗi khách / 1 phút",
            value: form.per_minute_per_user,
            min: 1,
            max: 120,
            hint: "1 – 120",
            key: "per_minute_per_user" as const,
          },
          {
            label: "Mỗi khách / 1 ngày",
            value: form.per_day_per_user,
            min: 1,
            max: 2000,
            hint: "1 – 2.000",
            key: "per_day_per_user" as const,
          },
          {
            label: "Toàn sàn / 1 phút",
            value: form.per_minute_global,
            min: 1,
            max: 1000,
            hint: "1 – 1.000",
            key: "per_minute_global" as const,
          },
          {
            label: "Toàn sàn / 1 ngày",
            value: form.per_day_global,
            min: 1,
            max: 50000,
            hint: "1 – 50.000",
            key: "per_day_global" as const,
          },
        ].map((field) => (
          <label
            key={field.key}
            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
          >
            <span className="block text-[11px] font-semibold text-[#64748B]">{field.label}</span>
            <input
              type="number"
              min={field.min}
              max={field.max}
              value={field.value}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  [field.key]: clampInt(e.target.value, prev[field.key], field.min, field.max),
                }))
              }
              className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-mono text-sm font-bold text-[#111827] focus:border-[#0A4396] focus:outline-none"
            />
            <span className="mt-1 block text-[10px] text-[#94A3B8]">Khoảng hợp lệ: {field.hint}</span>
          </label>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
        <div className="text-[11px] text-[#64748B]">
          {config.updated_at
            ? `Cập nhật gần nhất: ${new Date(config.updated_at).toLocaleString("vi-VN")}`
            : isLocalPreview
              ? "Đang xem trước cục bộ (chưa đồng bộ lên máy chủ)."
              : "Đang dùng hạn mức mặc định từ máy chủ."}
        </div>

        <button
          type="button"
          disabled={saving || !isDirty}
          onClick={() => void handleSaveClick()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A4396] px-4 text-xs font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Đang lưu..." : "Lưu hạn mức AI"}
        </button>
      </div>
    </section>
  );
}
