"use client";

import { useState } from "react";
import { resolveCategoryVisual } from "@/components/category-tokens";

export {
  resolvePrimaryProductImage,
  resolveProductGalleryImages,
} from "@/features/products/product-image-utils";

interface SafeProductImageProps {
  src: string | null | undefined;
  alt: string;
  categoryKey: string;
  imgClassName?: string;
  placeholderClassName?: string;
  iconClassName?: string;
  loading?: "lazy" | "eager";
}

export function SafeProductImage({
  src,
  alt,
  categoryKey,
  imgClassName = "h-full w-full object-cover",
  placeholderClassName = "flex h-full w-full items-center justify-center",
  iconClassName = "h-10 w-10 text-[#94A3B8]",
  loading = "lazy",
}: SafeProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanedSrc = src?.trim() || null;
  const visual = resolveCategoryVisual(categoryKey);
  const PlaceholderIcon = visual.icon;

  if (!cleanedSrc || failedSrc === cleanedSrc) {
    return (
      <div className={placeholderClassName}>
        <PlaceholderIcon className={iconClassName} strokeWidth={1.5} aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={cleanedSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      onError={() => setFailedSrc(cleanedSrc)}
      className={imgClassName}
    />
  );
}
