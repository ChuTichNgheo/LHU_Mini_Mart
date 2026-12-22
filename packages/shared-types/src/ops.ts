import type { PaymentStatus } from "./order.js";

export interface OrderVietQr {
  order_id: string;
  short_code: string;
  payment_id: string;
  bank_bin: string;
  bank_code: string;
  account_no: string;
  account_name: string;
  amount: number;
  transfer_content: string;
  qr_image_url: string;
  deeplink_url: string;
  payment_status: PaymentStatus;
  order_status: string;
  expires_at: string | null;
  remaining_seconds: number;
}

export interface UploadedMedia {
  url: string;
  thumbnail_url: string;
  object_key: string;
  thumbnail_key: string;
  width: number;
  height: number;
  size_bytes: number;
  format: string;
  backend: string;
}

export interface SiteSetting {
  key: string;
  value_json: unknown;
  category: string;
  description: string | null;
  is_public: boolean;
  updated_by: string | null;
  updated_at: string;
}

export type WebhookProcessStatus = "RECEIVED" | "PROCESSED" | "DUPLICATE" | "FAILED";

export interface WebhookLog {
  id: string;
  provider: string;
  external_tx_id: string | null;
  headers_redacted: Record<string, unknown>;
  payload_json: Record<string, unknown>;
  signature_valid: boolean;
  process_status: WebhookProcessStatus;
  error_detail: string | null;
  replayed_count: number;
  created_at: string;
}

export interface OpsTelemetry {
  environment: string;
  app_mode: string;
  database_status: string;
  redis_status: string;
  media_storage_backend: string;
  scheduler_running: boolean;
  telegram_configured: boolean;
  active_sse_subscribers: number;
  total_products: number;
  total_vendors: number;
  total_orders_today: number;
  pending_vietqr_orders: number;
  published_reviews: number;
  failed_webhooks_count: number;
}

export interface TelegramTestResult {
  sent: boolean;
  configured: boolean;
  detail: string;
}

export type AiKeyStatus = "CONFIGURED_AQ" | "MISSING" | "INVALID_PREFIX";

export interface AiQuotaConfig {
  enabled: boolean;
  per_minute_per_user: number;
  per_day_per_user: number;
  per_minute_global: number;
  per_day_global: number;
  key_status: AiKeyStatus;
  key_preview: string | null;
  active_model: string;
  fallback_models: string[];
  used_this_minute_global: number;
  used_today_global: number;
  minute_reset_after_seconds: number;
  day_reset_after_seconds: number;
  updated_at: string | null;
}

export interface UpdateAiQuotaConfigRequest {
  enabled: boolean;
  per_minute_per_user: number;
  per_day_per_user: number;
  per_minute_global: number;
  per_day_global: number;
}

export interface AiConnectionTestResult {
  ok: boolean;
  key_status: AiKeyStatus;
  model_used: string | null;
  latency_ms: number | null;
  detail: string;
}

export type FeatureFlagKey =
  | "enable_student_shop"
  | "enable_ai_assistant"
  | "enable_blog_cms"
  | "enable_express_delivery"
  | "enable_reviews"
  | "enable_admin_map_home"
  | "enable_promotions";

export interface FeatureFlags {
  enable_student_shop: boolean;
  enable_ai_assistant: boolean;
  enable_blog_cms: boolean;
  enable_express_delivery: boolean;
  enable_reviews: boolean;
  enable_admin_map_home: boolean;
  enable_promotions: boolean;
}

export type FeatureFlagsUpdate = Partial<FeatureFlags>;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  enable_student_shop: false,
  enable_ai_assistant: true,
  enable_blog_cms: true,
  enable_express_delivery: false,
  enable_reviews: true,
  enable_admin_map_home: true,
  enable_promotions: true,
};

export function mergeFeatureFlags(raw?: Partial<Record<string, unknown>> | null): FeatureFlags {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_FEATURE_FLAGS };
  }
  const readBool = (key: FeatureFlagKey): boolean => {
    const value = raw[key];
    return typeof value === "boolean" ? value : DEFAULT_FEATURE_FLAGS[key];
  };
  return {
    enable_student_shop: readBool("enable_student_shop"),
    enable_ai_assistant: readBool("enable_ai_assistant"),
    enable_blog_cms: readBool("enable_blog_cms"),
    enable_express_delivery: readBool("enable_express_delivery"),
    enable_reviews: readBool("enable_reviews"),
    enable_admin_map_home: readBool("enable_admin_map_home"),
    enable_promotions: readBool("enable_promotions"),
  };
}
