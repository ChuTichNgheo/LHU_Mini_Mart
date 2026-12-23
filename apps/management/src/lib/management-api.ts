import {
  ApiClientError,
  createLhuApiClient,
  type ApiSuccessEnvelope,
  type LhuMiniMartApiClient,
} from "@lhu-mini-mart/api-client";
import type {
  AdminVendorAccount,
  AiMenuDraftItem,
  AllocationSnapshot,
  ApiError,
  BlogCategorySlug,
  BlogPostDetail,
  Campus,
  CampusBulkStatusUpdate,
  CampusPreset,
  CampusStatus,
  Category,
  CompartmentCode,
  DeliveryFeeRules,
  DeliverySlot,
  DeliveryTask,
  InventoryItem,
  MapBoundsConfig,
  MapPinUpdate,
  Order,
  OrderItem,
  PickupStation,
  PickupTicket,
  Product,
  ProductReview,
  Promotion,
  RecordShipperCheckpointRequest,
  ReviewStatus,
  SeedAllocationResult,
  SeedCampusesResult,
  SeedCategoriesResult,
  Shipper,
  ShipperCheckpoint,
  SlotItemCap,
  SettlementBatch,
  UploadedMedia,
  Vendor,
  VendorAccountProvisionRequest,
  VendorAccountProvisionResponse,
  VendorCompliance,
  VendorConfirmationMode,
  VendorOrder,
  VendorOrderFeedItem,
  VendorPasswordResetResponse,
  VendorSettlement,
  VendorStatus,
  VendorType,
} from "@lhu-mini-mart/shared-types";

function resolveDefaultApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:8000";
  if (typeof window === "undefined") {
    return configured;
  }
  const host = window.location.hostname;
  const isLocalHost = host === "localhost" || host === "127.0.0.1";
  if (!isLocalHost && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configured)) {
    return configured.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)/i, `$1${host}`);
  }
  return configured;
}

export const DEFAULT_API_BASE_URL = resolveDefaultApiBaseUrl();

export type UnauthorizedHandler = (info: {
  readonly status: 401 | 403;
  readonly code?: string;
  readonly message?: string;
}) => void;

function shouldForceLogout(status: number, code?: string): status is 401 | 403 {
  if (status === 401) return true;
  if (status === 403 && code !== "FEATURE_DISABLED") return true;
  return false;
}

export class ManagementApiClient {
  readonly core: LhuMiniMartApiClient;
  private readonly baseUrl: string;
  private readonly getAccessToken: () => string | null;
  private readonly onUnauthorized?: UnauthorizedHandler;

  constructor(
    baseUrl: string,
    getAccessToken: () => string | null,
    onUnauthorized?: UnauthorizedHandler
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.getAccessToken = getAccessToken;
    this.onUnauthorized = onUnauthorized;
    this.core = createLhuApiClient({
      baseUrl: this.baseUrl,
      getAccessToken: () => this.getAccessToken() ?? undefined,
      fetchImpl: async (input, init) => {
        const method = (init?.method ?? "GET").toUpperCase();
        const res = await fetch(input, {
          ...init,
          ...(method === "GET" ? { cache: "no-store" as const } : {}),
        });
        const hadToken = Boolean(this.getAccessToken());
        if (hadToken && this.onUnauthorized && (res.status === 401 || res.status === 403)) {
          try {
            const cloned = (await res.clone().json()) as Partial<ApiError>;
            if (shouldForceLogout(res.status, cloned?.code)) {
              this.onUnauthorized({
                status: res.status as 401 | 403,
                code: cloned?.code,
                message: cloned?.message,
              });
            }
          } catch {
            this.onUnauthorized({ status: res.status as 401 | 403 });
          }
        }
        return res;
      },
    });
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (!headers.has("Accept")) {
      headers.set("Accept", "application/json");
    }
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const token = this.getAccessToken();
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const method = (init.method ?? "GET").toUpperCase();
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      ...(method === "GET" ? { cache: "no-store" as const } : {}),
      headers,
    });

    const json = (await response.json()) as ApiSuccessEnvelope<T> | ApiError;
    if (!response.ok) {
      const errBody = json as ApiError;
      if (token && this.onUnauthorized && shouldForceLogout(response.status, errBody?.code)) {
        this.onUnauthorized({
          status: response.status,
          code: errBody?.code,
          message: errBody?.message,
        });
      }
      throw new ApiClientError(response.status, {
        code: errBody?.code ?? "HTTP_ERROR",
        message: errBody?.message ?? `Lỗi kết nối API (${response.status})`,
        details: errBody?.details,
        request_id: errBody?.request_id,
      });
    }
    return (json as ApiSuccessEnvelope<T>).data;
  }

  // --- Auth Session ---
  getMe(): Promise<import("@lhu-mini-mart/shared-types").UserProfile> {
    return this.request("/api/v1/auth/me", { method: "GET" });
  }

  // --- Vendor Portal (T11 & Merchant KDS v3) ---
  getMyVendor(): Promise<Vendor> {
    return this.request<Vendor>("/api/v1/vendors/me", { method: "GET" });
  }

  listMyVendorOrders(vendorId?: string): Promise<VendorOrderFeedItem[]> {
    const qs = vendorId ? `?vendor_id=${encodeURIComponent(vendorId)}` : "";
    return this.request<VendorOrderFeedItem[]>(`/api/v1/orders/vendor-orders/mine${qs}`, {
      method: "GET",
    });
  }

  listVendorProducts(vendorId: string, includeInactive = true): Promise<Product[]> {
    return this.request<Product[]>(
      `/api/v1/vendor/products?vendor_id=${encodeURIComponent(vendorId)}&include_inactive=${
        includeInactive ? "true" : "false"
      }`,
      { method: "GET" }
    );
  }

  listCategories(): Promise<Category[]> {
    return this.core.listCategories();
  }

  seedCoreCategories(): Promise<SeedCategoriesResult> {
    return this.core.seedCoreCategories();
  }

  uploadMedia(
    file: Blob,
    filename: string,
    folder: "products" | "vendors" | "blog" | "reviews" | "fallback" = "products"
  ): Promise<UploadedMedia> {
    return this.core.uploadMedia(file, filename, folder);
  }

  createVendorProduct(payload: {
    vendor_id?: string;
    category_id: string;
    name: string;
    description?: string | null;
    base_price: number;
    max_portions?: number | null;
    image_url?: string | null;
    gallery_urls?: string[];
    is_active?: boolean;
  }): Promise<Product> {
    return this.request<Product>("/api/v1/vendor/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  updateVendorProduct(
    productId: string,
    payload: {
      category_id?: string;
      name?: string;
      description?: string | null;
      base_price?: number;
      max_portions?: number | null;
      image_url?: string | null;
      gallery_urls?: string[];
      is_active?: boolean;
    }
  ): Promise<Product> {
    return this.request<Product>(`/api/v1/vendor/products/${encodeURIComponent(productId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  deleteVendorProduct(productId: string): Promise<Product> {
    return this.request<Product>(`/api/v1/vendor/products/${encodeURIComponent(productId)}`, {
      method: "DELETE",
    });
  }

  confirmVendorOrder(vendorOrderId: string): Promise<VendorOrder> {
    return this.request<VendorOrder>(`/api/v1/orders/vendor-orders/${vendorOrderId}/confirm`, {
      method: "POST",
    });
  }

  markVendorOrderReady(vendorOrderId: string): Promise<VendorOrder> {
    return this.request<VendorOrder>(`/api/v1/orders/vendor-orders/${vendorOrderId}/ready`, {
      method: "POST",
    });
  }

  reportItemShortage(
    orderItemId: string,
    payload: { missing_qty: number; compensation_choice: "REFUND" | "VOUCHER" | "REPLACE" }
  ): Promise<OrderItem> {
    return this.request<OrderItem>(`/api/v1/orders/order-items/${orderItemId}/shortage`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  toggleProductActive(productId: string, isActive: boolean): Promise<Product> {
    return this.request<Product>(`/api/v1/vendor/products/${encodeURIComponent(productId)}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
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
    return this.core.generateVendorMenuDraft(payload);
  }

  saveDishMemory(
    vendorId: string,
    payload: { display_name: string; last_confirmed_price: number; sample_image_url?: string }
  ): Promise<unknown> {
    return this.request(`/api/v1/ai/vendors/${vendorId}/dish-memory`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  // --- Campuses, Map & Allocation (T12) ---
  listCampuses(): Promise<Campus[]> {
    return this.core.listCampuses();
  }

  seedDefaultCampuses(): Promise<SeedCampusesResult> {
    return this.core.seedDefaultCampuses();
  }

  updateCampusStatus(campusId: string, status: CampusStatus): Promise<Campus> {
    return this.request<Campus>(`/api/v1/campuses/${campusId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  bulkUpdateCampusStatus(payload: CampusBulkStatusUpdate): Promise<Campus[]> {
    return this.core.bulkUpdateCampusStatus(payload);
  }

  pinCampus(campusId: string, payload: MapPinUpdate): Promise<Campus> {
    return this.core.pinCampus(campusId, payload);
  }

  listVendors(): Promise<Vendor[]> {
    return this.core.listVendors();
  }

  updateVendorCampuses(vendorId: string, campusIds: string[]): Promise<Vendor> {
    return this.core.updateVendorCampuses(vendorId, { campus_ids: campusIds });
  }

  pinVendor(vendorId: string, payload: MapPinUpdate): Promise<Vendor> {
    return this.core.pinVendor(vendorId, payload);
  }

  updateVendorStatus(vendorId: string, vendorStatus: VendorStatus): Promise<Vendor> {
    return this.request<Vendor>(`/api/v1/vendors/${vendorId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ vendor_status: vendorStatus }),
    });
  }

  listStations(): Promise<PickupStation[]> {
    return this.core.listStations();
  }

  pinStation(stationId: string, payload: MapPinUpdate): Promise<PickupStation> {
    return this.core.pinStation(stationId, payload);
  }

  getMapBounds(): Promise<MapBoundsConfig> {
    return this.core.getMapBounds();
  }

  updateMapBounds(payload: MapBoundsConfig): Promise<MapBoundsConfig> {
    return this.core.updateMapBounds(payload);
  }

  listCampusPresets(): Promise<CampusPreset[]> {
    return this.core.listCampusPresets();
  }

  updateCampusPresets(presets: CampusPreset[]): Promise<CampusPreset[]> {
    return this.core.updateCampusPresets(presets);
  }

  listSlots(): Promise<DeliverySlot[]> {
    return this.core.listSlots();
  }

  seedDefaultAllocation(): Promise<SeedAllocationResult> {
    return this.core.seedDefaultAllocation();
  }

  listShippers(): Promise<Shipper[]> {
    return this.request<Shipper[]>("/api/v1/allocation/shippers", { method: "GET" });
  }

  updateShipperCampuses(shipperId: string, campusIds: string[]): Promise<Shipper> {
    return this.core.updateShipperCampuses(shipperId, { campus_ids: campusIds });
  }

  listSnapshots(): Promise<AllocationSnapshot[]> {
    return this.request<AllocationSnapshot[]>("/api/v1/allocation/snapshots", { method: "GET" });
  }

  lockAllocationSnapshot(payload: {
    slot_id: string;
    service_date: string;
    fee_rules: DeliveryFeeRules;
  }): Promise<AllocationSnapshot> {
    return this.request<AllocationSnapshot>("/api/v1/allocation/snapshots/lock", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // --- Shipper, Deliveries, Inventory, Vendors, Promotions, Finance (T13) ---
  listOrders(): Promise<Order[]> {
    return this.core.listOrders();
  }

  issuePickupTicket(payload: {
    order_id: string;
    station_id: string;
    preferred_compartment?: CompartmentCode;
  }): Promise<PickupTicket> {
    return this.core.issuePickupTicket(payload);
  }

  handoverTicket(ticketId: string, verifyPin: string): Promise<PickupTicket> {
    return this.request<PickupTicket>(`/api/v1/deliveries/tickets/${ticketId}/handover`, {
      method: "POST",
      body: JSON.stringify({ verify_pin: verifyPin }),
    });
  }

  fallbackDropTicket(ticketId: string, fallbackPhotoUrl: string): Promise<PickupTicket> {
    return this.request<PickupTicket>(`/api/v1/deliveries/tickets/${ticketId}/fallback-drop`, {
      method: "POST",
      body: JSON.stringify({ fallback_photo_url: fallbackPhotoUrl }),
    });
  }

  completeDeliveryTask(taskId: string, verifiedLabelOk: boolean): Promise<DeliveryTask> {
    return this.request<DeliveryTask>(`/api/v1/deliveries/tasks/${taskId}/complete`, {
      method: "POST",
      body: JSON.stringify({ verified_label_ok: verifiedLabelOk }),
    });
  }

  listShipperCheckpoints(): Promise<ShipperCheckpoint[]> {
    return this.core.listShipperCheckpoints();
  }

  recordShipperCheckpoint(payload: RecordShipperCheckpointRequest): Promise<ShipperCheckpoint> {
    return this.core.recordShipperCheckpoint(payload);
  }

  getRetailInventory(productId: string): Promise<InventoryItem> {
    return this.request<InventoryItem>(`/api/v1/inventory/retail/${encodeURIComponent(productId)}`, {
      method: "GET",
    });
  }

  updateRetailInventory(
    productId: string,
    payload: { sku: string; stock_qty: number; cost_price: number; expiry_date?: string | null }
  ): Promise<InventoryItem> {
    return this.request<InventoryItem>(`/api/v1/inventory/retail/${productId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  listSlotCaps(): Promise<SlotItemCap[]> {
    return this.request<SlotItemCap[]>("/api/v1/inventory/slot-caps", { method: "GET" });
  }

  upsertSlotCap(payload: {
    product_id: string;
    slot_id: string;
    service_date: string;
    max_portions: number;
  }): Promise<SlotItemCap> {
    return this.request<SlotItemCap>("/api/v1/inventory/slot-caps", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  updateVendorConfirmationMode(
    vendorId: string,
    confirmationMode: VendorConfirmationMode,
    reason = "Admin cập nhật cơ chế xác nhận Hybrid"
  ): Promise<Vendor> {
    return this.request<Vendor>(`/api/v1/vendors/${vendorId}/confirmation-mode`, {
      method: "PATCH",
      body: JSON.stringify({ confirmation_mode: confirmationMode, reason }),
    });
  }

  listAdminVendorAccounts(vendorType?: VendorType): Promise<AdminVendorAccount[]> {
    const qs = vendorType ? `?vendor_type=${encodeURIComponent(vendorType)}` : "";
    return this.request<AdminVendorAccount[]>(`/api/v1/vendors/admin/accounts${qs}`, {
      method: "GET",
    });
  }

  provisionVendorAccount(
    payload: VendorAccountProvisionRequest
  ): Promise<VendorAccountProvisionResponse> {
    return this.request<VendorAccountProvisionResponse>("/api/v1/vendors/admin/provision", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  updateVendorAccountStatus(
    vendorId: string,
    payload: { is_active: boolean; pause_vendor_when_locking?: boolean; reason?: string }
  ): Promise<AdminVendorAccount> {
    return this.request<AdminVendorAccount>(`/api/v1/vendors/${vendorId}/account-status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  resetVendorAccountPassword(
    vendorId: string,
    payload: { new_password?: string; reason?: string } = {}
  ): Promise<VendorPasswordResetResponse> {
    return this.request<VendorPasswordResetResponse>(`/api/v1/vendors/${vendorId}/reset-password`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  getVendorCompliance(vendorId: string): Promise<VendorCompliance> {
    return this.request<VendorCompliance>(`/api/v1/vendors/${vendorId}/compliance`, {
      method: "GET",
    });
  }

  listPromotions(): Promise<Promotion[]> {
    return this.core.listPromotions();
  }

  togglePromotion(promotionId: string, isActive: boolean): Promise<Promotion> {
    return this.request<Promotion>(`/api/v1/promotions/${promotionId}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
  }

  createSettlementBatch(payload: {
    slot_id: string;
    service_date: string;
  }): Promise<SettlementBatch> {
    return this.request<SettlementBatch>("/api/v1/payments/settlements/batches", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  approveVendorSettlement(settlementId: string): Promise<VendorSettlement> {
    return this.request<VendorSettlement>(
      `/api/v1/payments/settlements/vendors/${settlementId}/approve`,
      { method: "POST" }
    );
  }

  payVendorSettlement(
    settlementId: string,
    payload: { payout_idempotency_key: string; payout_tx_ref: string }
  ): Promise<VendorSettlement> {
    return this.request<VendorSettlement>(
      `/api/v1/payments/settlements/vendors/${settlementId}/pay`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  }

  // --- Wave 6: Moderation, CMS SEO Studio & Dev Console ---
  listAdminReviews(statusFilter?: ReviewStatus): Promise<ProductReview[]> {
    const qs = statusFilter ? `?status_filter=${encodeURIComponent(statusFilter)}` : "";
    return this.request<ProductReview[]>(`/api/v1/reviews/admin${qs}`, { method: "GET" });
  }

  updateReviewStatus(reviewId: string, status: ReviewStatus): Promise<ProductReview> {
    return this.request<ProductReview>(`/api/v1/reviews/${encodeURIComponent(reviewId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  listProductsAdmin(includeInactive = true): Promise<Product[]> {
    return this.request<Product[]>(
      `/api/v1/catalog/products?include_inactive=${includeInactive ? "true" : "false"}`,
      { method: "GET" }
    );
  }

  updateProductSeo(
    productId: string,
    payload: {
      name?: string;
      base_price?: number;
      description?: string;
      image_url?: string;
      seo_title?: string;
      seo_description?: string;
      is_active?: boolean;
    }
  ): Promise<Product> {
    return this.request<Product>(`/api/v1/catalog/products/${encodeURIComponent(productId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  createBlogPost(payload: {
    slug: string;
    title: string;
    excerpt: string;
    content_markdown: string;
    cover_image_url?: string;
    category_slug: BlogCategorySlug;
    is_published?: boolean;
  }): Promise<BlogPostDetail> {
    return this.request<BlogPostDetail>("/api/v1/blog/posts", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  updateBlogPost(
    postId: string,
    payload: {
      title?: string;
      excerpt?: string;
      content_markdown?: string;
      cover_image_url?: string;
      is_published?: boolean;
    }
  ): Promise<BlogPostDetail> {
    return this.request<BlogPostDetail>(`/api/v1/blog/posts/${encodeURIComponent(postId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async triggerStorefrontRevalidate(paths: string[], secret?: string): Promise<{ ok: boolean }> {
    const storefrontUrl =
      (import.meta.env.VITE_CUSTOMER_URL as string | undefined)?.trim().replace(/\/+$/, "") ||
      "http://localhost:3000";
    const res = await fetch(`${storefrontUrl}/api/revalidate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(secret ? { "x-revalidate-secret": secret } : {}),
      },
      body: JSON.stringify({ paths }),
    });
    return { ok: res.ok };
  }

  listAuditLogs(limit = 40): Promise<
    Array<{
      id: string;
      actor_id: string | null;
      actor_role: string;
      action: string;
      target_table: string;
      target_id: string;
      payload_json: Record<string, unknown> | null;
      created_at: string;
    }>
  > {
    return this.request(`/api/v1/ops/audit-logs?limit=${limit}`, { method: "GET" });
  }

  releaseExpiredOrders(): Promise<{
    released_order_count: number;
    released_order_ids: string[];
  }> {
    return this.request("/api/v1/ops/maintenance/release-expired", { method: "POST" });
  }
}
