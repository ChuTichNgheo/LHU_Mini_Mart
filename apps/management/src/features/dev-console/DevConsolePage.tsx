import { useCallback, useEffect, useState } from "react";
import type {
  AiQuotaConfig,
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
  Sliders,
  Terminal,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import { AiQuotaControlPanel } from "./AiQuotaControlPanel";

const SANDBOX_TELEMETRY: OpsTelemetry = {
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
  total_orders_today: 42,
  pending_vietqr_orders: 2,
  published_reviews: 19,
  failed_webhooks_count: 0,
};

const SANDBOX_SETTINGS: SiteSetting[] = [
  {
    key: "express_enabled",
    value_json: false,
    category: "FEATURE_FLAG",
    description: "Bật/tắt chế độ Giao liền Express",
    is_public: true,
    updated_by: null,
    updated_at: new Date().toISOString(),
  },
  {
    key: "student_shop_promo_0pct",
    value_json: true,
    category: "FEATURE_FLAG",
    description: "Ưu đãi 0% hoa hồng tháng đầu cho Shop Sinh viên LHU",
    is_public: true,
    updated_by: null,
    updated_at: new Date().toISOString(),
  },
];

const SANDBOX_AI_CONFIG: AiQuotaConfig = {
  enabled: true,
  per_minute_per_user: 5,
  per_day_per_user: 30,
  per_minute_global: 30,
  per_day_global: 500,
  key_status: "CONFIGURED_AQ",
  key_preview: "AQ.****DEMO",
  active_model: "gemini-3.5-flash-lite",
  fallback_models: ["gemini-flash-lite-latest", "gemini-3.1-flash-lite"],
  used_this_minute_global: 2,
  used_today_global: 38,
  minute_reset_after_seconds: 42,
  day_reset_after_seconds: 28800,
  updated_at: null,
};

export function DevConsolePage() {
  const { api, session } = useAuth();
  const [loading, setLoading] = useState(false);
  const [telemetry, setTelemetry] = useState<OpsTelemetry>(SANDBOX_TELEMETRY);
  const [settings, setSettings] = useState<SiteSetting[]>(SANDBOX_SETTINGS);
  const [aiConfig, setAiConfig] = useState<AiQuotaConfig>(SANDBOX_AI_CONFIG);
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
    if (!session || session.isSandboxMode) return;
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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không tải được dữ liệu Dev Console.");
    } finally {
      setLoading(false);
    }
  }, [api, session]);

  useEffect(() => {
    void loadConsole();
  }, [loadConsole]);

  async function handleSaveAiConfig(payload: UpdateAiQuotaConfigRequest) {
    try {
      if (session && !session.isSandboxMode) {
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
    try {
      if (session && !session.isSandboxMode) {
        const res = await api.core.testAiConnection();
        if (res.ok) {
          toast.success(res.detail);
        } else {
          toast.error(res.detail);
        }
        await loadConsole();
      } else {
        toast.success("Kiểm tra AI (Sandbox): Khóa AQ. hợp lệ, kết nối gemini-3.5-flash-lite OK!");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kiểm tra kết nối AI thất bại.");
    }
  }

  async function handleToggleFlag(setting: SiteSetting) {
    const nextVal = !Boolean(setting.value_json);
    try {
      if (session && !session.isSandboxMode) {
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
      toast.success(`Đã cập nhật cờ "${setting.key}" = ${String(nextVal)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cập nhật Feature Flag thất bại.");
    }
  }

  async function handleTestTelegram() {
    try {
      if (session && !session.isSandboxMode) {
        const res = await api.core.testTelegramAlert();
        toast.info(res.detail);
      } else {
        toast.success("Telegram Ops Bot (Sandbox): Đã gửi thử tin nhắn cảnh báo tới chủ sàn!");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gửi thử Telegram thất bại.");
    }
  }

  async function handleReleaseExpired() {
    try {
      if (session && !session.isSandboxMode) {
        const res = await api.releaseExpiredOrders();
        toast.success(`Đã nhả suất cho ${res.released_order_count} đơn VietQR quá hạn 10 phút.`);
        await loadConsole();
      } else {
        toast.success("Worker nhả suất 10p (Sandbox): Không có đơn quá hạn tồn đọng.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Chạy worker nhả suất thất bại.");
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
      feature_flags: settings,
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
    toast.success("Đã tải Ops Snapshot Backup 1 chạm! (Dùng scripts/backup/backup.ps1 cho full pg_dump)");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-[#D8E2EE] bg-[#16213E] p-5 text-[#FAF9F5]">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-black sm:text-xl">
            <Terminal className="h-5 w-5 text-[#F8B08E]" />
            Solo Founder Dev Console &amp; Go-Live Ops
          </h1>
          <p className="text-xs text-[#A6B6D4]">
            Telemetry thời gian thực · Webhook Logs + Replay · Audit Logs · Feature Flags · Backup
            DB 1 chạm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTestTelegram()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1F7A72] px-3 text-xs font-extrabold text-white hover:bg-[#175F58]"
          >
            <Send className="h-3.5 w-3.5" />
            Test Telegram
          </button>
          <button
            type="button"
            onClick={() => void handleReleaseExpired()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#D85A2A] px-3 text-xs font-extrabold text-white hover:bg-[#BF481C]"
          >
            <Clock className="h-3.5 w-3.5" />
            Nhả suất 10p
          </button>
          <button
            type="button"
            onClick={handleOneClickBackup}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-extrabold text-white hover:bg-white/20"
          >
            <HardDriveDownload className="h-3.5 w-3.5 text-[#FBBF24]" />
            Backup DB 1 chạm
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadConsole()}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-extrabold text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Telemetry Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "PostgreSQL", val: telemetry.database_status.toUpperCase(), ok: telemetry.database_status === "ok" },
          { label: "Redis", val: telemetry.redis_status.toUpperCase(), ok: telemetry.redis_status === "ok" },
          { label: "Media Storage", val: telemetry.media_storage_backend, ok: true },
          { label: "SSE Subscribers", val: String(telemetry.active_sse_subscribers), ok: true },
          { label: "Đơn hôm nay", val: String(telemetry.total_orders_today), ok: true },
          { label: "VietQR đang chờ", val: String(telemetry.pending_vietqr_orders), ok: telemetry.pending_vietqr_orders < 10 },
          { label: "Webhook lỗi", val: String(telemetry.failed_webhooks_count), ok: telemetry.failed_webhooks_count === 0 },
          { label: "Reviews công khai", val: String(telemetry.published_reviews), ok: true },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] p-3.5"
          >
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#52607A]">
              <span>{item.label}</span>
              <Database className="h-3.5 w-3.5 text-[#8492A6]" />
            </div>
            <div
              className={`mt-1 font-mono text-lg font-black ${
                item.ok ? "text-[#16213E]" : "text-red-700"
              }`}
            >
              {item.val}
            </div>
          </div>
        ))}
      </div>

      {/* Điều khiển Trợ lý AI & Hạn mức Lượt gọi Phút / Ngày */}
      <AiQuotaControlPanel
        config={aiConfig}
        isSandboxMode={Boolean(session?.isSandboxMode)}
        onSave={handleSaveAiConfig}
        onTestConnection={handleTestAiConnection}
      />

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Feature Flags / Site Settings */}
        <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 lg:col-span-5">
          <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
            <Sliders className="h-4 w-4 text-[#D85A2A]" />
            Feature Flags &amp; Site Settings
          </h2>
          <div className="mt-3 space-y-2.5">
            {settings
              .filter((s) => s.category !== "AI_QUOTA")
              .map((s) => {
              const isBool = typeof s.value_json === "boolean";
              return (
                <div
                  key={s.key}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#D8E2EE] bg-white p-3"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-extrabold text-[#16213E]">{s.key}</div>
                    <p className="text-[11px] text-[#52607A]">
                      {s.description ?? s.category}
                    </p>
                  </div>
                  {isBool ? (
                    <button
                      type="button"
                      onClick={() => void handleToggleFlag(s)}
                      className={`h-8 shrink-0 rounded-full px-3 text-[11px] font-extrabold transition ${
                        s.value_json
                          ? "bg-[#1F7A72] text-white"
                          : "bg-[#EDF3FA] text-[#52607A]"
                      }`}
                    >
                      {s.value_json ? "BẬT" : "TẮT"}
                    </button>
                  ) : (
                    <code className="rounded bg-[#EDF3FA] px-2 py-0.5 font-mono text-[11px] font-bold">
                      {JSON.stringify(s.value_json)}
                    </code>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Webhook Logs + Replay & Audit Logs */}
        <section className="space-y-4 lg:col-span-7">
          <div className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
              <Webhook className="h-4 w-4 text-[#1F7A72]" />
              SePay Webhook Logs &amp; 1-Tap Replay ({webhooks.length})
            </h2>
            {webhooks.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#52607A]">
                Chưa có bản ghi webhook SePay nào (headers nhạy cảm tự động redact).
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {webhooks.slice(0, 8).map((wh) => (
                  <div
                    key={wh.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D8E2EE] bg-white p-3 text-xs"
                  >
                    <div>
                      <span className="font-mono font-extrabold text-[#16213E]">
                        {wh.external_tx_id ?? wh.id.slice(0, 8)}
                      </span>
                      <span className="ml-2 rounded-full bg-[#EDF3FA] px-2 py-0.5 text-[10px] font-extrabold text-[#52607A]">
                        {wh.process_status}
                      </span>
                      {wh.error_detail && (
                        <p className="mt-0.5 text-[11px] text-red-700">{wh.error_detail}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleReplayWebhook(wh.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#16213E] px-2.5 text-[11px] font-extrabold text-white hover:bg-[#D85A2A]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Replay
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
              <Activity className="h-4 w-4 text-[#D85A2A]" />
              Audit Logs Bất biến ({auditLogs.length})
            </h2>
            {auditLogs.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#52607A]">
                Mọi thao tác duyệt Shop, đổi trạng thái, đối soát đều ghi Audit Log server-side.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#D8E2EE] text-xs">
                {auditLogs.slice(0, 8).map((log) => (
                  <li key={log.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="font-mono font-bold text-[#16213E]">
                      {log.action} <span className="text-[#52607A]">({log.target_table})</span>
                    </span>
                    <span className="text-[11px] text-[#52607A]">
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
