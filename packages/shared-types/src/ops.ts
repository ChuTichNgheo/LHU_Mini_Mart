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
