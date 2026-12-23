import type {
  AiConnectionTestResult,
  AiMenuDraftItem,
  AiQuotaConfig,
  ApiError,
  ApplyPromotionRequest,
  ApplyPromotionResult,
  AuthPublicConfig,
  AuthTokenResponse,
  BlogCategorySlug,
  BlogPostDetail,
  BlogPostSummary,
  BudgetFilterTier,
  Campus,
  CampusBulkStatusUpdate,
  CampusPreset,
  CampusStatus,
  CaptchaChallenge,
  Category,
  ContactMessageRequest,
  CreateOrderRequest,
  CreateReviewRequest,
  DeliverySlot,
  FeatureFlags,
  FeatureFlagsUpdate,
  GoogleOAuthLoginRequest,
  MapBoundsConfig,
  MapPinUpdate,
  OpsTelemetry,
  Order,
  OrderVietQr,
  PasswordLoginRequest,
  PickupStation,
  PickupTicket,
  Product,
  ProductDetail,
  ProductReview,
  ProductReviewSummary,
  ProductSourceType,
  Promotion,
  RecordShipperCheckpointRequest,
  RegisterRequest,
  SeedAllocationResult,
  SeedCampusesResult,
  SeedCategoriesResult,
  Shipper,
  ShipperCheckpoint,
  SiteSetting,
  TelegramTestResult,
  UpdateAiQuotaConfigRequest,
  UploadedMedia,
  UserProfile,
  Vendor,
  VendorOrder,
  VendorPublicDetail,
  VendorStatus,
  VendorType,
  WebhookLog,
} from "@lhu-mini-mart/shared-types";
import { mergeFeatureFlags } from "@lhu-mini-mart/shared-types";

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  request_id?: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;
  readonly requestId?: string;

  constructor(status: number, error: ApiError) {
    super(error.message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = error.code;
    this.details = error.details;
    this.requestId = error.request_id;
  }
}

export interface LhuApiClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null | undefined;
  fetchImpl?: typeof fetch;
}

export interface HealthData {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  app_mode: "SANDBOX" | "LIVE";
  checks: {
    database: string;
    redis: string;
  };
}

export interface AiChatHistoryTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AiChatPayload {
  message: string;
  budget_vnd?: number;
  need_tag?: "EXAM_ROOM" | "RAINY_DAY" | "END_OF_MONTH" | "LUNCH" | "STUDY_GROUP";
  history?: AiChatHistoryTurn[];
}

export interface AiChatReply {
  reply: string;
  mode: "REAL_DB_TOOLS" | "GEMINI_PROXY" | "OLLAMA_PROXY";
  tools_used: string[];
  suggested_items: Array<{
    product_id: string;
    name: string;
    source_type: string;
    base_price: number;
  }>;
}

export class LhuMiniMartApiClient {
  private readonly baseUrl: string;
  private readonly getAccessToken?: () => string | null | undefined;
  private readonly fetchImpl: typeof fetch;

  constructor(options: LhuApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.getAccessToken = options.getAccessToken;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private async request<T>(
    path: string,
    init: RequestInit & { query?: Record<string, string | number | boolean | undefined> } = {}
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (init.query) {
      for (const [k, v] of Object.entries(init.query)) {
        if (v !== undefined && v !== "") {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const headers = new Headers(init.headers);
    if (!headers.has("Accept")) {
      headers.set("Accept", "application/json");
    }
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const token = this.getAccessToken?.();
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const response = await this.fetchImpl(url.toString(), {
      ...init,
      headers,
    });

    const json = (await response.json()) as ApiSuccessEnvelope<T> | ApiError;
    if (!response.ok) {
      const errBody = json as ApiError;
      throw new ApiClientError(response.status, {
        code: errBody?.code ?? "HTTP_ERROR",
        message: errBody?.message ?? `Request failed (${response.status})`,
        details: errBody?.details,
        request_id: errBody?.request_id,
      });
    }

    return (json as ApiSuccessEnvelope<T>).data;
  }

  // --- Health ---
  health(): Promise<HealthData> {
    return this.request<HealthData>("/health", { method: "GET" });
  }

  // --- Auth ---
  getAuthConfig(): Promise<AuthPublicConfig> {
    return this.request<AuthPublicConfig>("/api/v1/auth/config", { method: "GET" });
  }

  getCaptchaChallenge(): Promise<CaptchaChallenge> {
    return this.request<CaptchaChallenge>("/api/v1/auth/captcha/challenge", { method: "GET" });
  }

  register(payload: RegisterRequest): Promise<AuthTokenResponse> {
    return this.request<AuthTokenResponse>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  loginWithPassword(payload: PasswordLoginRequest): Promise<AuthTokenResponse> {
    return this.request<AuthTokenResponse>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  loginWithGoogle(payload: GoogleOAuthLoginRequest): Promise<AuthTokenResponse> {
    return this.request<AuthTokenResponse>("/api/v1/auth/google", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  getMe(): Promise<UserProfile> {
    return this.request<UserProfile>("/api/v1/auth/me", { method: "GET" });
  }

  // --- Campuses & Vendors (Campus-First) ---
  listCampuses(params?: { status?: CampusStatus; is_pinned?: boolean }): Promise<Campus[]> {
    return this.request<Campus[]>("/api/v1/campuses", { method: "GET", query: params });
  }

  seedDefaultCampuses(): Promise<SeedCampusesResult> {
    return this.request<SeedCampusesResult>("/api/v1/campuses/seed-default", {
      method: "POST",
    });
  }

  bulkUpdateCampusStatus(payload: CampusBulkStatusUpdate): Promise<Campus[]> {
    return this.request<Campus[]>("/api/v1/campuses/bulk-status", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  pinCampus(campusId: string, payload: MapPinUpdate): Promise<Campus> {
    return this.request<Campus>(`/api/v1/campuses/${encodeURIComponent(campusId)}/pin`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  listVendors(params?: {
    campus_id?: string;
    vendor_status?: VendorStatus;
    vendor_type?: VendorType;
    is_pinned?: boolean;
  }): Promise<Vendor[]> {
    return this.request<Vendor[]>("/api/v1/vendors", { method: "GET", query: params });
  }

  updateVendorCampuses(vendorId: string, payload: { campus_ids: string[] }): Promise<Vendor> {
    return this.request<Vendor>(`/api/v1/vendors/${encodeURIComponent(vendorId)}/campuses`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  pinVendor(vendorId: string, payload: MapPinUpdate): Promise<Vendor> {
    return this.request<Vendor>(`/api/v1/vendors/${encodeURIComponent(vendorId)}/pin`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  // --- Catalog & Promotions ---
  listCategories(): Promise<Category[]> {
    return this.request<Category[]>("/api/v1/catalog/categories", { method: "GET" });
  }

  seedCoreCategories(): Promise<SeedCategoriesResult> {
    return this.request<SeedCategoriesResult>("/api/v1/catalog/categories/seed-core", {
      method: "POST",
    });
  }

  listProducts(params?: {
    category_slug?: string;
    source_type?: ProductSourceType;
    vendor_id?: string;
    campus_id?: string;
    budget_tier?: BudgetFilterTier;
    q?: string;
  }): Promise<Product[]> {
    return this.request<Product[]>("/api/v1/catalog/products", { method: "GET", query: params });
  }

  listPromotions(): Promise<Promotion[]> {
    return this.request<Promotion[]>("/api/v1/promotions", { method: "GET" });
  }

  applyPromotion(payload: ApplyPromotionRequest): Promise<ApplyPromotionResult> {
    return this.request<ApplyPromotionResult>("/api/v1/promotions/apply", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // --- Allocation, Map Config, Orders & Deliveries ---
  listStations(params?: { campus_id?: string; is_pinned?: boolean }): Promise<PickupStation[]> {
    return this.request<PickupStation[]>("/api/v1/allocation/stations", {
      method: "GET",
      query: params,
    });
  }

  pinStation(stationId: string, payload: MapPinUpdate): Promise<PickupStation> {
    return this.request<PickupStation>(
      `/api/v1/allocation/stations/${encodeURIComponent(stationId)}/pin`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
  }

  listSlots(): Promise<DeliverySlot[]> {
    return this.request<DeliverySlot[]>("/api/v1/allocation/slots", { method: "GET" });
  }

  seedDefaultAllocation(): Promise<SeedAllocationResult> {
    return this.request<SeedAllocationResult>("/api/v1/allocation/seed-default", {
      method: "POST",
    });
  }

  listShippers(params?: { campus_id?: string }): Promise<Shipper[]> {
    return this.request<Shipper[]>("/api/v1/allocation/shippers", {
      method: "GET",
      query: params,
    });
  }

  updateShipperCampuses(shipperId: string, payload: { campus_ids: string[] }): Promise<Shipper> {
    return this.request<Shipper>(
      `/api/v1/allocation/shippers/${encodeURIComponent(shipperId)}/campuses`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      }
    );
  }

  getMapBounds(): Promise<MapBoundsConfig> {
    return this.request<MapBoundsConfig>("/api/v1/allocation/map-bounds", { method: "GET" });
  }

  updateMapBounds(payload: MapBoundsConfig): Promise<MapBoundsConfig> {
    return this.request<MapBoundsConfig>("/api/v1/allocation/map-bounds", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  listCampusPresets(): Promise<CampusPreset[]> {
    return this.request<CampusPreset[]>("/api/v1/allocation/campus-presets", { method: "GET" });
  }

  updateCampusPresets(presets: CampusPreset[]): Promise<CampusPreset[]> {
    return this.request<CampusPreset[]>("/api/v1/allocation/campus-presets", {
      method: "PUT",
      body: JSON.stringify({ presets }),
    });
  }

  createOrder(payload: CreateOrderRequest): Promise<Order> {
    return this.request<Order>("/api/v1/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  listOrders(): Promise<Order[]> {
    return this.request<Order[]>("/api/v1/orders", { method: "GET" });
  }

  issuePickupTicket(payload: {
    order_id: string;
    station_id: string;
    preferred_compartment?: "A" | "B" | "C" | "D" | "E" | "F";
  }): Promise<PickupTicket> {
    return this.request<PickupTicket>("/api/v1/deliveries/tickets", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  listShipperCheckpoints(): Promise<ShipperCheckpoint[]> {
    return this.request<ShipperCheckpoint[]>("/api/v1/deliveries/checkpoints", {
      method: "GET",
    });
  }

  recordShipperCheckpoint(payload: RecordShipperCheckpointRequest): Promise<ShipperCheckpoint> {
    return this.request<ShipperCheckpoint>("/api/v1/deliveries/checkpoints", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // --- Blog, Contact & AI ---
  listBlogPosts(params?: {
    category_slug?: BlogCategorySlug;
    q?: string;
  }): Promise<BlogPostSummary[]> {
    return this.request<BlogPostSummary[]>("/api/v1/blog/posts", { method: "GET", query: params });
  }

  getBlogPost(slug: string): Promise<BlogPostDetail> {
    return this.request<BlogPostDetail>(`/api/v1/blog/posts/${encodeURIComponent(slug)}`, {
      method: "GET",
    });
  }

  submitContact(payload: ContactMessageRequest): Promise<{ id: string }> {
    return this.request<{ id: string }>("/api/v1/contact", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  chatWithAi(payload: AiChatPayload): Promise<AiChatReply> {
    return this.request<AiChatReply>("/api/v1/ai/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  getAiAdminConfig(): Promise<AiQuotaConfig> {
    return this.request<AiQuotaConfig>("/api/v1/ai/admin/config", { method: "GET" });
  }

  updateAiAdminConfig(payload: UpdateAiQuotaConfigRequest): Promise<AiQuotaConfig> {
    return this.request<AiQuotaConfig>("/api/v1/ai/admin/config", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  testAiConnection(): Promise<AiConnectionTestResult> {
    return this.request<AiConnectionTestResult>("/api/v1/ai/admin/test", { method: "POST" });
  }

  generateVendorMenuDraft(payload: {
    vendor_id: string;
    detected_dishes: Array<{
      detected_name: string;
      confidence: "HIGH" | "MEDIUM" | "LOW";
      cropped_image_url: string;
      bounding_box?: [number, number, number, number];
    }>;
  }): Promise<AiMenuDraftItem[]> {
    return this.request<AiMenuDraftItem[]>("/api/v1/ai/vendor-menu-draft", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // --- Wave 1 Commercial SEO, VietQR, Reviews, Media & Ops ---
  getProductBySlug(slug: string): Promise<ProductDetail> {
    return this.request<ProductDetail>(
      `/api/v1/catalog/products/by-slug/${encodeURIComponent(slug)}`,
      { method: "GET" }
    );
  }

  getVendorBySlug(slug: string): Promise<VendorPublicDetail> {
    return this.request<VendorPublicDetail>(
      `/api/v1/vendors/by-slug/${encodeURIComponent(slug)}`,
      { method: "GET" }
    );
  }

  getOrderVietQr(orderId: string): Promise<OrderVietQr> {
    return this.request<OrderVietQr>(
      `/api/v1/payments/orders/${encodeURIComponent(orderId)}/vietqr`,
      { method: "GET" }
    );
  }

  getOrderPaymentStreamUrl(orderId: string): string {
    return `${this.baseUrl}/api/v1/payments/orders/${encodeURIComponent(orderId)}/stream`;
  }

  getAccessTokenValue(): string | null {
    return this.getAccessToken?.() ?? null;
  }

  getOrderPickupTicket(orderId: string): Promise<PickupTicket> {
    return this.request<PickupTicket>(
      `/api/v1/deliveries/orders/${encodeURIComponent(orderId)}/ticket`,
      { method: "GET" }
    );
  }

  getOpsStreamUrl(): string {
    return `${this.baseUrl}/api/v1/ops/stream`;
  }

  listProductReviews(productId: string, limit = 30): Promise<ProductReviewSummary> {
    return this.request<ProductReviewSummary>(
      `/api/v1/reviews/products/${encodeURIComponent(productId)}`,
      { method: "GET", query: { limit } }
    );
  }

  createReview(payload: CreateReviewRequest): Promise<ProductReview> {
    return this.request<ProductReview>("/api/v1/reviews", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  getPublicFlags(): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>("/api/v1/ops/public-flags", { method: "GET" });
  }

  async getFeatureFlags(): Promise<FeatureFlags> {
    const raw = await this.request<Partial<Record<string, unknown>>>("/api/v1/config/flags", {
      method: "GET",
    });
    return mergeFeatureFlags(raw);
  }

  async updateFeatureFlags(payload: FeatureFlagsUpdate): Promise<FeatureFlags> {
    const raw = await this.request<Partial<Record<string, unknown>>>(
      "/api/v1/ops/feature-flags",
      {
        method: "PUT",
        body: JSON.stringify(payload),
      }
    );
    return mergeFeatureFlags(raw);
  }

  getOpsTelemetry(): Promise<OpsTelemetry> {
    return this.request<OpsTelemetry>("/api/v1/ops/telemetry", { method: "GET" });
  }

  listSiteSettings(): Promise<SiteSetting[]> {
    return this.request<SiteSetting[]>("/api/v1/ops/settings", { method: "GET" });
  }

  upsertSiteSetting(
    key: string,
    payload: { value_json: unknown; category?: string; description?: string; is_public?: boolean }
  ): Promise<SiteSetting> {
    return this.request<SiteSetting>(`/api/v1/ops/settings/${encodeURIComponent(key)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  listWebhookLogs(limit = 50): Promise<WebhookLog[]> {
    return this.request<WebhookLog[]>("/api/v1/ops/webhooks", { method: "GET", query: { limit } });
  }

  replayWebhookLog(logId: string): Promise<{ processed: boolean; already_processed: boolean; message: string }> {
    return this.request(`/api/v1/ops/webhooks/${encodeURIComponent(logId)}/replay`, {
      method: "POST",
    });
  }

  testTelegramAlert(): Promise<TelegramTestResult> {
    return this.request<TelegramTestResult>("/api/v1/ops/telegram/test", { method: "POST" });
  }

  // --- Wave 1.5 Student Shops Marketplace ---
  applyStudentShop(payload: {
    name: string;
    short_name: string;
    student_faculty: string;
    story: string;
    student_card_photo_url?: string;
    cover_image_url?: string;
    campus_ids: string[];
    supported_fulfillment?: Array<"STATION_BATCH" | "CAMPUS_MEETUP">;
    map_x?: number | null;
    map_y?: number | null;
    is_pinned?: boolean;
  }): Promise<Vendor> {
    return this.request<Vendor>("/api/v1/student-shops/apply", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  updateMyStudentShopCampuses(payload: { campus_ids: string[] }): Promise<Vendor> {
    return this.request<Vendor>("/api/v1/student-shops/me/campuses", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  getMyStudentShop(): Promise<{
    shop: Vendor | null;
    products: Product[];
    pending_product_count: number;
    approved_product_count: number;
  }> {
    return this.request("/api/v1/student-shops/me", { method: "GET" });
  }

  listMyStudentShopOrders(): Promise<VendorOrder[]> {
    return this.request<VendorOrder[]>("/api/v1/student-shops/me/orders", { method: "GET" });
  }

  confirmVendorOrder(vendorOrderId: string): Promise<VendorOrder> {
    return this.request<VendorOrder>(
      `/api/v1/orders/vendor-orders/${encodeURIComponent(vendorOrderId)}/confirm`,
      { method: "POST" }
    );
  }

  markVendorOrderReady(vendorOrderId: string): Promise<VendorOrder> {
    return this.request<VendorOrder>(
      `/api/v1/orders/vendor-orders/${encodeURIComponent(vendorOrderId)}/ready`,
      { method: "POST" }
    );
  }

  submitStudentProduct(payload: {
    category_id: string;
    name: string;
    description?: string;
    base_price: number;
    origin_type: "STANDARD" | "HANDMADE" | "HOMEMADE_FOOD" | "RESELL_IMPORT" | "SECONDHAND";
    stock_qty_simple?: number;
    image_url?: string;
    gallery_urls?: string[];
    quick_notes?: string[];
    tags?: string[];
  }): Promise<Product> {
    return this.request<Product>("/api/v1/student-shops/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  listPendingStudentShops(): Promise<Vendor[]> {
    return this.request<Vendor[]>("/api/v1/student-shops/admin/pending-shops", { method: "GET" });
  }

  reviewStudentShop(
    vendorId: string,
    payload: {
      approval_status: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
      approval_note?: string;
      commission_rate?: number;
    }
  ): Promise<Vendor> {
    return this.request<Vendor>(
      `/api/v1/student-shops/admin/shops/${encodeURIComponent(vendorId)}/review`,
      { method: "PATCH", body: JSON.stringify(payload) }
    );
  }

  listPendingStudentProducts(): Promise<Product[]> {
    return this.request<Product[]>("/api/v1/student-shops/admin/pending-products", {
      method: "GET",
    });
  }

  moderateStudentProduct(
    productId: string,
    payload: {
      moderation_status: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
      moderation_note?: string;
    }
  ): Promise<Product> {
    return this.request<Product>(
      `/api/v1/student-shops/admin/products/${encodeURIComponent(productId)}/moderate`,
      { method: "PATCH", body: JSON.stringify(payload) }
    );
  }

  markMeetupHandover(vendorOrderId: string): Promise<unknown> {
    return this.request(
      `/api/v1/orders/vendor-orders/${encodeURIComponent(vendorOrderId)}/meetup-handover`,
      { method: "POST" }
    );
  }

  confirmMeetupReceived(vendorOrderId: string): Promise<unknown> {
    return this.request(
      `/api/v1/orders/vendor-orders/${encodeURIComponent(vendorOrderId)}/meetup-confirm`,
      { method: "POST" }
    );
  }

  async uploadMedia(
    file: Blob,
    filename: string,
    folder: "products" | "vendors" | "blog" | "reviews" | "fallback" = "products"
  ): Promise<UploadedMedia> {
    const form = new FormData();
    form.append("file", file, filename);
    const url = new URL(`${this.baseUrl}/api/v1/media/upload`);
    url.searchParams.set("folder", folder);
    const headers = new Headers({ Accept: "application/json" });
    const token = this.getAccessToken?.();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await this.fetchImpl(url.toString(), {
      method: "POST",
      headers,
      body: form,
    });
    const json = (await response.json()) as { data: UploadedMedia; code?: string; message?: string };
    if (!response.ok) {
      throw new ApiClientError(response.status, {
        code: json.code ?? "UPLOAD_FAILED",
        message: json.message ?? "Tải ảnh thất bại",
      });
    }
    return json.data;
  }
}

export function createLhuApiClient(options: LhuApiClientOptions): LhuMiniMartApiClient {
  return new LhuMiniMartApiClient(options);
}
