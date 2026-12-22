import { useCallback, useEffect, useState } from "react";
import type {
  AiConnectionTestResult,
  AiQuotaConfig,
  FeatureFlagKey,
  OpsTelemetry,
  SiteSetting,
  UpdateAiQuotaConfigRequest,
  WebhookLog,
} from "@lhu-mini-mart/shared-types";
import {
  Activity,
  Clock,
  Database,
  HardDriveDownload,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Sliders,
  ToggleRight,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import { useFeatureFlags } from "../../lib/feature-flags-context";
import { AiQuotaControlPanel } from "./AiQuotaControlPanel";

const FEATURE_FLAG_ITEMS: ReadonlyArray<{
  readonly key: FeatureFlagKey;
  readonly label: string;
  readonly description: string;
}> = [
  {
    key: "enable_student_shop",
    label: "Shop Sinh viên LHU",
    description: "Bật phân hệ đăng ký Shop SV, duyệt sản phẩm SV & tự giao sân trường.",
  },
  {
    key: "enable_reviews",
    label: "Đánh giá O2O",
    description: "Cho phép sinh viên đánh giá món ăn và hiển thị tab duyệt đánh giá.",
  },
  {
    key: "enable_promotions",
    label: "Khuyến mãi & Mã giảm giá",
    description: "Hiển thị mục Khuyến mãi trong sidebar và áp dụng mã giảm giá khi đặt hàng.",
  },
  {
    key: "enable_blog_cms",
    label: "CMS & Blog SEO",
    description: "Bật mục quản lý bài viết Blog Shoppable và kho ảnh WebP.",
  },
  {
    key: "enable_admin_map_home",
    label: "Bản đồ Điều phối (MapLibre)",
    description: "Hiển thị mục Bản đồ LHU trong sidebar Admin (không ghi đè trang chủ Đơn hàng).",
  },
  {
    key: "enable_ai_assistant",
    label: "Trợ lý AI & Chụp ảnh món",
    description: "Bật nút Chụp ảnh món AI cho Quán đối tác và Trợ lý AI trên trang khách.",
  },
  {
    key: "enable_express_delivery",
    label: "Giao liền Express",
    description: "Bật tùy chọn giao nhanh Express ngoài khung đợt giao gom tiêu chuẩn.",
  },
];

const DEFAULT_TELEMETRY: OpsTelemetry = {
  environment: "production-ready",
  app_mode: "LIVE",
  database_status: "ok",
  redis_status: "ok",
  media_storage_backend: "LOCAL",
  scheduler_running: true,
  telegram_configured: true,
  active_sse_subscribers: 3,
  total_products: 28,
  total_vendors: 6,
  total_orders_today: 48,
  pending_vietqr_orders: 2,
  published_reviews: 19,
  failed_webhooks_count: 0,
};

const DEFAULT_SETTINGS: SiteSetting[] = [
  {
    key: "student_shop_promo_0pct",
    value_json: true,
    category: "OPERATIONS",
    description: "Ưu đãi 0% hoa hồng tháng đầu cho Shop Sinh viên LHU",
    is_public: true,
    updated_by: null,
    updated_at: new Date().toISOString(),
  },
];

const DEFAULT_AI_CONFIG: AiQuotaConfig = {
  enabled: true,
  per_minute_per_user: 5,
  per_day_per_user: 30,
  per_minute_global: 30,
  per_day_global: 500,
  key_status: "MISSING",
  key_preview: null,
  active_model: "gemini-2.5-flash",
  fallback_models: ["gemini-2.0-flash", "gemini-2.5-flash-lite"],
  used_this_minute_global: 0,
  used_today_global: 0,
  minute_reset_after_seconds: 60,
  day_reset_after_seconds: 86400,
  updated_at: null,
};

export function DevConsolePage() {
  const { api, session } = useAuth();
  const { flags, updateFlags, refreshFlags } = useFeatureFlags();
  const isLive = Boolean(session && !session.isSandboxMode);

  const [loading, setLoading] = useState(false);
  const [updatingFlagKey, setUpdatingFlagKey] = useState<FeatureFlagKey | null>(null);
  const [telemetry, setTelemetry] = useState<OpsTelemetry | null>(() =>
    isLive ? null : DEFAULT_TELEMETRY
  );
  const [settings, setSettings] = useState<SiteSetting[]>(() =>
    isLive ? [] : DEFAULT_SETTINGS
  );
  const [aiConfig, setAiConfig] = useState<AiQuotaConfig>(DEFAULT_AI_CONFIG);
  const [lastAiTestResult, setLastAiTestResult] = useState<AiConnectionTestResult | null>(null);
  const [webhooks, setWebhooks] = useState<WebhookLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: string;
      actor_role: string;
      action: string;
      target_table: string;
      target_id: string;
      created_at: string;
    }>
  >([]);

  const loadConsole = useCallback(async () => {
    if (!isLive) return;
    setLoading(true);
    try {
      const [tel, setList, aiCfg, whList, audList] = await Promise.all([
        api.core.getOpsTelemetry(),
        api.core.listSiteSettings(),
        api.core.getAiAdminConfig(),
        api.core.listWebhookLogs(30),
        api.listAuditLogs(30),
      ]);
      setTelemetry(tel);
      setSettings(setList);
      setAiConfig(aiCfg);
      setWebhooks(whList);
      setAuditLogs(audList);
      await refreshFlags();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không tải được dữ liệu cấu hình.");
    } finally {
      setLoading(false);
    }
  }, [api, isLive, refreshFlags]);

  useEffect(() => {
    void loadConsole();
  }, [loadConsole]);

  async function handleToggleFeatureFlag(key: FeatureFlagKey, label: string) {
    const nextValue = !flags[key];
    setUpdatingFlagKey(key);
    try {
      await updateFlags({ [key]: nextValue });
      toast.success(`Đã ${nextValue ? "BẬT" : "TẮT"} tính năng "${label}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật Feature Flag.");
    } finally {
      setUpdatingFlagKey(null);
    }
  }

  async function handleSaveAiConfig(payload: UpdateAiQuotaConfigRequest) {
    try {
      if (isLive) {
        const updated = await api.core.updateAiAdminConfig(payload);
        setAiConfig(updated);
      } else {
        setAiConfig((prev) => ({
          ...prev,
          ...payload,
          updated_at: new Date().toISOString(),
        }));
      }
      toast.success("Đã cập nhật hạn mức lượt gọi AI — có hiệu lực ngay lập tức!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không lưu được hạn mức AI.");
    }
  }

  async function handleTestAiConnection() {
    setLastAiTestResult(null);
    if (!isLive) {
      const msg = "Cần đăng nhập tài khoản Admin kết nối API thật để kiểm tra Google Gemini.";
      setLastAiTestResult({
        ok: false,
        key_status: aiConfig.key_status,
        model_used: aiConfig.active_model,
        latency_ms: null,
        detail: msg,
      });
      toast.error(msg);
      return;
    }

    try {
      const res = await api.core.testAiConnection();
      setLastAiTestResult(res);
      if (res.ok) toast.success(res.detail);
      else toast.error(res.detail);
      await loadConsole();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Kiểm tra kết nối AI thất bại.";
      setLastAiTestResult({
        ok: false,
        key_status: aiConfig.key_status,
        model_used: aiConfig.active_model,
        latency_ms: null,
        detail: msg,
      });
      toast.error(msg);
    }
  }

  async function handleToggleSiteSetting(setting: SiteSetting) {
    const nextVal = !Boolean(setting.value_json);
    try {
      if (isLive) {
        const updated = await api.core.upsertSiteSetting(setting.key, {
          value_json: nextVal,
          category: setting.category,
          description: setting.description ?? undefined,
          is_public: setting.is_public,
        });
        setSettings((prev) => prev.map((s) => (s.key === setting.key ? updated : s)));
      } else {
        setSettings((prev) =>
          prev.map((s) => (s.key === setting.key ? { ...s, value_json: nextVal } : s))
        );
      }
      toast.success(`Đã cập nhật cấu hình "${setting.key}" = ${String(nextVal)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cập nhật cấu hình thất bại.");
    }
  }

  async function handleTestTelegram() {
    try {
      if (isLive) {
        const res = await api.core.testTelegramAlert();
        toast.info(res.detail);
      } else {
        toast.success("Đã gửi thử tin nhắn cảnh báo Telegram tới quản trị viên.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gửi thử Telegram thất bại.");
    }
  }

  async function handleReleaseExpired() {
    try {
      if (isLive) {
        const res = await api.releaseExpiredOrders();
        toast.success(`Đã nhả suất cho ${res.released_order_count} đơn VietQR quá hạn 10 phút.`);
        await loadConsole();
      } else {
        toast.success("Kiểm tra đơn quá hạn 10 phút: Không có đơn tồn đọng.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Chạy tác vụ nhả suất thất bại.");
    }
  }

  async function handleReplayWebhook(logId: string) {
    try {
      const res = await api.core.replayWebhookLog(logId);
      toast.success(res.message);
      await loadConsole();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Replay webhook thất bại.");
    }
  }

  function handleOneClickBackup() {
    const snapshot = {
      exported_at: new Date().toISOString(),
      service: "LHU Mini Mart Production",
      telemetry,
      feature_flags: flags,
      site_settings: settings,
      recent_webhooks_count: webhooks.length,
      recent_audit_logs_count: auditLogs.length,
      pg_dump_command_windows: ".\\scripts\\backup\\backup.ps1",
      pg_dump_command_linux: "./scripts/backup/backup.sh",
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lhu-ops-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("Đã tải bản sao lưu cấu hình Ops JSON.");
  }

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[#111827]">
            <Settings className="h-5 w-5 text-[#0A4396]" />
            Cấu hình Hệ thống &amp; Vận hành
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Quản lý Feature Flags · Hạn mức AI · Telemetry thời gian thực · Webhook SePay &amp; Audit Logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTestTelegram()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396]"
          >
            <Send className="h-3.5 w-3.5 text-[#0A4396]" />
            Test Telegram
          </button>
          <button
            type="button"
            onClick={() => void handleReleaseExpired()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396]"
          >
            <Clock className="h-3.5 w-3.5 text-[#D97706]" />
            Nhả suất 10p
          </button>
          <button
            type="button"
            onClick={handleOneClickBackup}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A4396] px-3 text-xs font-semibold text-white transition hover:bg-[#08357A]"
          >
            <HardDriveDownload className="h-3.5 w-3.5" />
            Sao lưu cấu hình
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadConsole()}
            aria-label="Làm mới dữ liệu cấu hình"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#0A4396] hover:text-[#0A4396]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* QUẢN LÝ FEATURE FLAGS (7 CỜ TÍNH NĂNG) */}
      <section
        aria-label="Quản lý Feature Flags"
        className="rounded-xl border border-[#E2E8F0] bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3.5">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#111827]">
              <ToggleRight className="h-4.5 w-4.5 text-[#0A4396]" />
              Quản lý Feature Flags (Bật/Tắt Tính năng)
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Bật hoặc tắt ngay các phân hệ mở rộng trên thanh điều hướng Admin, Quán đối tác và trang Khách hàng.
            </p>
          </div>
          <span className="rounded-full bg-[#EBF3FF] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0A4396]">
            {Object.values(flags).filter(Boolean).length}/7 đang bật
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {FEATURE_FLAG_ITEMS.map((item) => {
            const enabled = flags[item.key];
            const busy = updatingFlagKey === item.key;
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 transition hover:border-[#CBD5E1]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#111827]">{item.label}</span>
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#64748B] ring-1 ring-[#E2E8F0]">
                      {item.key}
                    </code>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">{item.description}</p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`Bật tắt ${item.label}`}
                  disabled={busy}
                  onClick={() => void handleToggleFeatureFlag(item.key, item.label)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                    enabled ? "bg-[#0A4396]" : "bg-[#CBD5E1]"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      enabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Telemetry Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: "PostgreSQL",
            val: telemetry ? telemetry.database_status.toUpperCase() : "—",
            ok: telemetry ? telemetry.database_status === "ok" : true,
          },
          {
            label: "Redis",
            val: telemetry ? telemetry.redis_status.toUpperCase() : "—",
            ok: telemetry ? telemetry.redis_status === "ok" : true,
          },
          {
            label: "Lưu trữ ảnh",
            val: telemetry ? telemetry.media_storage_backend : "—",
            ok: true,
          },
          {
            label: "Kết nối SSE",
            val: telemetry ? String(telemetry.active_sse_subscribers) : "—",
            ok: true,
          },
          {
            label: "Đơn hôm nay",
            val: telemetry ? String(telemetry.total_orders_today) : "—",
            ok: true,
          },
          {
            label: "VietQR đang chờ",
            val: telemetry ? String(telemetry.pending_vietqr_orders) : "—",
            ok: telemetry ? telemetry.pending_vietqr_orders < 10 : true,
          },
          {
            label: "Webhook lỗi",
            val: telemetry ? String(telemetry.failed_webhooks_count) : "—",
            ok: telemetry ? telemetry.failed_webhooks_count === 0 : true,
          },
          {
            label: "Đánh giá công khai",
            val: telemetry ? String(telemetry.published_reviews) : "—",
            ok: true,
          },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
              <span>{item.label}</span>
              <Database className="h-3.5 w-3.5 text-[#94A3B8]" />
            </div>
            <div
              className={`mt-1.5 font-mono text-lg font-bold tabular-nums ${
                item.ok ? "text-[#111827]" : "text-[#DC2626]"
              }`}
            >
              {item.val}
            </div>
          </div>
        ))}
      </div>

      {/* Điều khiển Trợ lý AI & Hạn mức Lượt gọi */}
      <AiQuotaControlPanel
        config={aiConfig}
        isLocalPreview={!isLive}
        lastTestResult={lastAiTestResult}
        onSave={handleSaveAiConfig}
        onTestConnection={handleTestAiConnection}
      />

      {/* Site Settings + Webhooks + Audit Logs */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#111827]">
            <Sliders className="h-4 w-4 text-[#0A4396]" />
            Tham số vận hành (Site Settings)
          </h2>
          <div className="mt-3 space-y-2.5">
            {settings
              .filter((s) => s.category !== "AI_QUOTA" && s.key !== "feature_flags")
              .map((s) => {
                const isBool = typeof s.value_json === "boolean";
                return (
                  <div
                    key={s.key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-semibold text-[#111827]">{s.key}</div>
                      <p className="text-[11px] text-[#64748B]">{s.description ?? s.category}</p>
                    </div>
                    {isBool ? (
                      <button
                        type="button"
                        onClick={() => void handleToggleSiteSetting(s)}
                        className={`h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold transition ${
                          s.value_json
                            ? "bg-[#16A34A] text-white"
                            : "bg-[#E2E8F0] text-[#64748B]"
                        }`}
                      >
                        {s.value_json ? "BẬT" : "TẮT"}
                      </button>
                    ) : (
                      <code className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#111827] ring-1 ring-[#E2E8F0]">
                        {JSON.stringify(s.value_json)}
                      </code>
                    )}
                  </div>
                );
              })}
          </div>
        </section>

        <section className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#111827]">
              <Webhook className="h-4 w-4 text-[#0A4396]" />
              SePay Webhook Logs &amp; Replay ({webhooks.length})
            </h2>
            {webhooks.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#64748B]">
                Chưa có bản ghi webhook SePay nào (header nhạy cảm tự động che).
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {webhooks.slice(0, 8).map((wh) => (
                  <div
                    key={wh.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#111827]">
                        {wh.external_tx_id ?? wh.id.slice(0, 8)}
                      </span>
                      <span className="ml-2 rounded-full bg-[#EBF3FF] px-2 py-0.5 text-[10px] font-semibold text-[#0A4396]">
                        {wh.process_status}
                      </span>
                      {wh.error_detail && (
                        <p className="mt-0.5 text-[11px] text-[#DC2626]">{wh.error_detail}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleReplayWebhook(wh.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0A4396] px-2.5 text-[11px] font-semibold text-white hover:bg-[#08357A]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Replay
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#111827]">
              <Activity className="h-4 w-4 text-[#0A4396]" />
              Nhật ký thao tác bất biến ({auditLogs.length})
            </h2>
            {auditLogs.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#64748B]">
                Mọi thao tác duyệt Shop, đổi trạng thái, đối soát đều ghi Audit Log phía máy chủ.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#F1F5F9] text-xs">
                {auditLogs.slice(0, 8).map((log) => (
                  <li key={log.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="font-mono font-semibold text-[#111827]">
                      {log.action} <span className="text-[#64748B]">({log.target_table})</span>
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      {log.actor_role} · {new Date(log.created_at).toLocaleTimeString("vi-VN")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
