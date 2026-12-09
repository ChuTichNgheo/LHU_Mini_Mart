import type {
  AiMenuDraftItem,
  ApiError,
  ApplyPromotionRequest,
  ApplyPromotionResult,
  AuthTokenResponse,
  BlogCategorySlug,
  BlogPostDetail,
  BlogPostSummary,
  BudgetFilterTier,
  Campus,
  Category,
  ContactMessageRequest,
  CreateOrderRequest,
  DeliverySlot,
  DeliveryZone,
  GoogleOAuthLoginRequest,
  Order,
  PasswordLoginRequest,
  PickupStation,
  PickupTicket,
  Product,
  ProductSourceType,
  Promotion,
  UserProfile,
  Vendor,
} from "@lhu-mini-mart/shared-types";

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

export interface AiChatPayload {
  message: string;
  budget_vnd?: number;
  need_tag?: "EXAM_ROOM" | "RAINY_DAY" | "END_OF_MONTH" | "LUNCH" | "STUDY_GROUP";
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

  // --- Campuses & Vendors ---
  listZones(): Promise<DeliveryZone[]> {
    return this.request<DeliveryZone[]>("/api/v1/campuses/zones", { method: "GET" });
  }

  listCampuses(): Promise<Campus[]> {
    return this.request<Campus[]>("/api/v1/campuses", { method: "GET" });
  }

  listVendors(params?: { zone_id?: string }): Promise<Vendor[]> {
    return this.request<Vendor[]>("/api/v1/vendors", { method: "GET", query: params });
  }

  // --- Catalog & Promotions ---
  listCategories(): Promise<Category[]> {
    return this.request<Category[]>("/api/v1/catalog/categories", { method: "GET" });
  }

  listProducts(params?: {
    category_slug?: string;
    source_type?: ProductSourceType;
    vendor_id?: string;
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

  // --- Allocation, Orders & Deliveries ---
  listStations(): Promise<PickupStation[]> {
    return this.request<PickupStation[]>("/api/v1/allocation/stations", { method: "GET" });
  }

  listSlots(): Promise<DeliverySlot[]> {
    return this.request<DeliverySlot[]>("/api/v1/allocation/slots", { method: "GET" });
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
}

export function createLhuApiClient(options: LhuApiClientOptions): LhuMiniMartApiClient {
  return new LhuMiniMartApiClient(options);
}
