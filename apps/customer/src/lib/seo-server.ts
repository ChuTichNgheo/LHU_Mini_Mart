import { createLhuApiClient } from "@lhu-mini-mart/api-client";
import type {
  BlogPostDetail,
  BlogPostSummary,
  Campus,
  Category,
  DeliverySlot,
  Product,
  ProductDetail,
  ProductReviewSummary,
  Vendor,
  VendorPublicDetail,
} from "@lhu-mini-mart/shared-types";
import {
  FALLBACK_BLOG_DETAILS,
  FALLBACK_CAMPUSES,
  FALLBACK_CATEGORIES,
  FALLBACK_PRODUCTS,
  FALLBACK_SLOTS,
  FALLBACK_VENDORS,
} from "@/features/products/fallback-catalog-data";
import { withServerCache } from "@/lib/server-cache";

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

function getApiClient() {
  return createLhuApiClient({
    baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000",
  });
}

export interface StorefrontBootstrapData {
  campuses: Campus[];
  slots: DeliverySlot[];
  categories: Category[];
  products: Product[];
  usingFallback: boolean;
}

export async function fetchStorefrontBootstrap(): Promise<StorefrontBootstrapData> {
  return withServerCache("storefront:bootstrap", async () => {
    const api = getApiClient();
    try {
      const [campuses, slots, categories, products] = await Promise.all([
        api.listCampuses(),
        api.listSlots(),
        api.listCategories(),
        api.listProducts(),
      ]);
      return { campuses, slots, categories, products, usingFallback: false };
    } catch {
      return {
        campuses: FALLBACK_CAMPUSES,
        slots: FALLBACK_SLOTS,
        categories: FALLBACK_CATEGORIES,
        products: FALLBACK_PRODUCTS,
        usingFallback: true,
      };
    }
  });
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
      rating_avg: detail.product.rating_avg ?? 4.9,
      review_count: detail.product.review_count ?? 0,
      breakdown: { "5": detail.product.review_count ?? 0 },
      reviews: [],
    };
    try {
      reviews = await api.listProductReviews(detail.product.id, 20);
    } catch {
      // Giữ tổng quan sao mặc định nếu chưa có review
    }
    return { detail, reviews };
  } catch {
    const product = FALLBACK_PRODUCTS.find((p) => p.slug === slug || p.id === slug);
    if (!product) return null;
    const category =
      FALLBACK_CATEGORIES.find((c) => c.id === product.category_id) ?? FALLBACK_CATEGORIES[0];
    const vendor =
      FALLBACK_VENDORS.find((v) => v.id === product.vendor_id) ?? FALLBACK_VENDORS[0];
    const related = FALLBACK_PRODUCTS.filter(
      (p) => p.id !== product.id && p.category_id === product.category_id
    ).slice(0, 4);

    return {
      detail: {
        product,
        category,
        vendor: {
          id: vendor.id,
          slug: vendor.slug ?? null,
          name: vendor.name,
          short_name: vendor.short_name,
          vendor_type: vendor.vendor_type,
          vendor_status: vendor.vendor_status,
          cover_image_url: vendor.cover_image_url ?? null,
          story: vendor.story ?? null,
        },
        related_products: related,
      },
      reviews: {
        product_id: product.id,
        rating_avg: product.rating_avg ?? 4.9,
        review_count: product.review_count ?? 24,
        breakdown: { "5": 20, "4": 4 },
        reviews: [
          {
            id: "88888888-8888-4888-8888-888888888801",
            product_id: product.id,
            order_id: "88888888-8888-4888-8888-888888888811",
            user_id: "88888888-8888-4888-8888-888888888821",
            author_display_name: "Minh K. · SV Cơ sở 3",
            rating: 5,
            comment: "Đặt lúc 11:10, 12:00 xuống trạm Ngăn B nhận nóng hổi đúng giá gốc tại quán.",
            photo_urls: [],
            is_verified_purchase: true,
            status: "PUBLISHED",
            created_at: "2026-12-08T05:15:00Z",
          },
          {
            id: "88888888-8888-4888-8888-888888888802",
            product_id: product.id,
            order_id: "88888888-8888-4888-8888-888888888812",
            user_id: "88888888-8888-4888-8888-888888888822",
            author_display_name: "Thảo N. · KTX LHU",
            rating: 5,
            comment: "Ghi chú không hành quán làm chuẩn, đóng gói sạch sẽ không bị đổ.",
            photo_urls: [],
            is_verified_purchase: true,
            status: "PUBLISHED",
            created_at: "2026-12-07T05:20:00Z",
          },
        ],
      },
    };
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
    const category = FALLBACK_CATEGORIES.find((c) => c.slug === slug);
    if (!category) return null;
    const products = FALLBACK_PRODUCTS.filter((p) => p.category_id === category.id);
    return { category, allCategories: FALLBACK_CATEGORIES, products };
  }
}

export async function fetchVendorDetailBySlug(slug: string): Promise<{
  detail: VendorPublicDetail;
  products: Product[];
} | null> {
  const api = getApiClient();
  try {
    const detail = await api.getVendorBySlug(slug);
    const products = await api.listProducts({ vendor_id: detail.vendor.id });
    return { detail, products };
  } catch {
    const vendor = FALLBACK_VENDORS.find((v) => v.slug === slug || v.id === slug);
    if (!vendor) return null;
    const products = FALLBACK_PRODUCTS.filter((p) => p.vendor_id === vendor.id);
    return {
      detail: {
        vendor,
        food_safety_status: "VERIFIED",
        is_verified_partner: true,
        products: products as unknown as Record<string, unknown>[],
      },
      products,
    };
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
    const found = FALLBACK_BLOG_DETAILS.find((p) => p.slug === slug);
    if (!found) return null;
    const related = FALLBACK_BLOG_DETAILS.filter((p) => p.slug !== slug).slice(0, 2);
    return { ...found, related_posts: related };
  }
}

export async function fetchAllProductsForLookup(): Promise<Product[]> {
  try {
    return await getApiClient().listProducts();
  } catch {
    return FALLBACK_PRODUCTS;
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
  try {
    const [campuses, categories, products, vendors, posts] = await Promise.all([
      api.listCampuses(),
      api.listCategories(),
      api.listProducts(),
      api.listVendors(),
      api.listBlogPosts(),
    ]);
    return { campuses, categories, products, vendors, posts };
  } catch {
    return {
      campuses: FALLBACK_CAMPUSES,
      categories: FALLBACK_CATEGORIES,
      products: FALLBACK_PRODUCTS,
      vendors: FALLBACK_VENDORS,
      posts: FALLBACK_BLOG_DETAILS,
    };
  }
}
