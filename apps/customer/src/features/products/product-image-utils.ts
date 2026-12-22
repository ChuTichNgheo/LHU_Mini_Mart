import type { Product } from "@lhu-mini-mart/shared-types";

export function resolvePrimaryProductImage(
  product: Pick<Product, "gallery_urls" | "image_url">
): string | null {
  const fromGallery = product.gallery_urls?.find(
    (url) => typeof url === "string" && url.trim().length > 0
  );
  if (fromGallery) return fromGallery.trim();
  if (typeof product.image_url === "string" && product.image_url.trim().length > 0) {
    return product.image_url.trim();
  }
  return null;
}

export function resolveProductGalleryImages(
  product: Pick<Product, "gallery_urls" | "image_url">
): string[] {
  const result: string[] = [];
  if (product.gallery_urls) {
    for (const raw of product.gallery_urls) {
      const cleaned = raw?.trim();
      if (cleaned && !result.includes(cleaned)) result.push(cleaned);
    }
  }
  const fallback = product.image_url?.trim();
  if (fallback && !result.includes(fallback)) {
    result.push(fallback);
  }
  return result;
}
