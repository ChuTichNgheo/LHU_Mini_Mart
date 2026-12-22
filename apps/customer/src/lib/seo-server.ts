import { createLhuApiClient } from "@lhu-mini-mart/api-client";
import type {
  BlogPostDetail,
  BlogPostSummary,
  Campus,
  Category,
  DeliverySlot,
  FeatureFlags,
  Product,
  ProductDetail,
  ProductReviewSummary,
  Vendor,
  VendorPublicDetail,
} from "@lhu-mini-mart/shared-types";

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Chuẩn hóa URL ảnh/asset về đúng domain canonical (loại bỏ www. gây 308 redirect
 * hoặc biến đường dẫn tương đối thành URL tuyệt đối).
 */
export function normalizeSiteAssetUrl(
  rawUrl: string | null | undefined,
  siteUrl: string = getSiteUrl()
): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) {
    return `${siteUrl}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    const canonical = new URL(siteUrl);
    const stripWww = (host: string) => host.replace(/^www\./i, "").toLowerCase();
    if (stripWww(parsed.hostname) === stripWww(canonical.hostname)) {
      return `${canonical.origin}${parsed.pathname}${parsed.search}`;
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

let buildApiUnreachableUntil = 0;

/**
 * Fetch wrapper luôn dùng `cache: "no-store"` để mọi thay đổi từ Admin
 * (campuses, feature flags, sản phẩm, đợt giao) có hiệu lực ngay khi reload trang.
 * Trong lúc `next build`, dùng timeout ngắn + circuit breaker để không treo build khi API tắt.
 */
export function createNoStoreFetch(): typeof fetch {
  return async (input, init) => {
    const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
    if (isBuildPhase && Date.now() < buildApiUnreachableUntil) {
      throw new Error("API temporarily skipped during static build");
    }

    const timeoutMs = isBuildPhase ? 2_000 : 8_000;
    const isGet = !init?.method || init.method.toUpperCase() === "GET";

    const runOnce = async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await globalThis.fetch(input, {
          ...init,
          ...(isGet ? { cache: "no-store" as const } : {}),
          signal: init?.signal ?? controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      const res = await runOnce();
      if (!isBuildPhase && isGet && res.status >= 500) {
        return await runOnce();
      }
      return res;
    } catch (err) {
      if (isBuildPhase) {
        buildApiUnreachableUntil = Date.now() + 60_000;
        throw err;
      }
      if (isGet) {
        return await runOnce();
      }
      throw err;
    }
  };
}

export function createIsrFetch(_revalidateSeconds = 0): typeof fetch {
  return createNoStoreFetch();
}

function getApiClient() {
  return createLhuApiClient({
    baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000",
    fetchImpl: createNoStoreFetch(),
  });
}

export interface StorefrontBootstrapData {
  campuses: Campus[];
  slots: DeliverySlot[];
  categories: Category[];
  products: Product[];
  usingFallback: boolean;
  loadError?: boolean;
}

export async function fetchFeatureFlagsServer(): Promise<FeatureFlags | null> {
  try {
    return await getApiClient().getFeatureFlags();
  } catch {
    return null;
  }
}

export async function fetchStorefrontBootstrap(): Promise<StorefrontBootstrapData> {
  const api = getApiClient();
  const [campusesRes, slotsRes, categoriesRes, productsRes] = await Promise.allSettled([
    api.listCampuses(),
    api.listSlots(),
    api.listCategories(),
    api.listProducts(),
  ]);

  const anyFailed =
    campusesRes.status === "rejected" ||
    slotsRes.status === "rejected" ||
    categoriesRes.status === "rejected" ||
    productsRes.status === "rejected";

  return {
    campuses: campusesRes.status === "fulfilled" ? campusesRes.value : [],
    slots: slotsRes.status === "fulfilled" ? slotsRes.value : [],
    categories: categoriesRes.status === "fulfilled" ? categoriesRes.value : [],
    products: productsRes.status === "fulfilled" ? productsRes.value : [],
    usingFallback: false,
    loadError: anyFailed,
  };
}

export async function fetchProductDetailBySlug(slug: string): Promise<{
  detail: ProductDetail;
  reviews: ProductReviewSummary;
} | null> {
  const api = getApiClient();
  try {
    const detail = await api.getProductBySlug(slug);
    let reviews: ProductReviewSummary = {
      product_id: detail.product.id,
      rating_avg: detail.product.rating_avg ?? 0,
      review_count: detail.product.review_count ?? 0,
      breakdown: {},
      reviews: [],
    };
    try {
      reviews = await api.listProductReviews(detail.product.id, 20);
    } catch {
      // Giữ rỗng nếu tính năng đánh giá đang tắt hoặc chưa có đánh giá
    }
    return { detail, reviews };
  } catch {
    return null;
  }
}

export async function fetchCategoryPageData(slug: string): Promise<{
  category: Category;
  allCategories: Category[];
  products: Product[];
} | null> {
  const api = getApiClient();
  try {
    const [allCategories, products] = await Promise.all([
      api.listCategories(),
      api.listProducts({ category_slug: slug }),
    ]);
    const category = allCategories.find((c) => c.slug === slug);
    if (!category) return null;
    return { category, allCategories, products };
  } catch {
    return null;
  }
}

export async function fetchVendorDetailBySlug(slug: string): Promise<{
  detail: VendorPublicDetail;
  products: Product[];
  categories: Category[];
} | null> {
  const api = getApiClient();
  try {
    const detail = await api.getVendorBySlug(slug);
    const [products, categories] = await Promise.all([
      api.listProducts({ vendor_id: detail.vendor.id }),
      api.listCategories().catch(() => [] as Category[]),
    ]);
    return { detail, products, categories };
  } catch {
    return null;
  }
}

export async function fetchCampusPageData(code: string): Promise<{
  campus: Campus;
  allCampuses: Campus[];
  slots: DeliverySlot[];
  featuredProducts: Product[];
  categories: Category[];
} | null> {
  const normalized = code.trim().toUpperCase();
  const bootstrap = await fetchStorefrontBootstrap();
  const campus = bootstrap.campuses.find(
    (c) => c.short_code.toUpperCase() === normalized
  );
  if (!campus) return null;

  return {
    campus,
    allCampuses: bootstrap.campuses,
    slots: bootstrap.slots,
    featuredProducts: bootstrap.products.slice(0, 8),
    categories: bootstrap.categories,
  };
}

export async function fetchBlogDetailWithFallback(slug: string): Promise<BlogPostDetail | null> {
  const api = getApiClient();
  try {
    return await api.getBlogPost(slug);
  } catch {
    return null;
  }
}

export async function fetchAllProductsForLookup(): Promise<Product[]> {
  try {
    return await getApiClient().listProducts();
  } catch {
    return [];
  }
}

export async function fetchSitemapEntities(): Promise<{
  campuses: Campus[];
  categories: Category[];
  products: Product[];
  vendors: Vendor[];
  posts: BlogPostSummary[];
}> {
  const api = getApiClient();
  const [campusesRes, categoriesRes, productsRes, vendorsRes, postsRes] = await Promise.allSettled([
    api.listCampuses(),
    api.listCategories(),
    api.listProducts(),
    api.listVendors(),
    api.listBlogPosts(),
  ]);

  return {
    campuses: campusesRes.status === "fulfilled" ? campusesRes.value : [],
    categories: categoriesRes.status === "fulfilled" ? categoriesRes.value : [],
    products: productsRes.status === "fulfilled" ? productsRes.value : [],
    vendors: vendorsRes.status === "fulfilled" ? vendorsRes.value : [],
    posts: postsRes.status === "fulfilled" ? postsRes.value : [],
  };
}
