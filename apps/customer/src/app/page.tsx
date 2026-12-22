import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import { ProductCatalog } from "@/features/products/product-catalog";
import { buildOrganizationSchema, buildWebSiteSchema } from "@/lib/json-ld";
import { fetchStorefrontBootstrap, getSiteUrl } from "@/lib/seo-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default async function HomePage() {
  const initialData = await fetchStorefrontBootstrap();
  const siteUrl = getSiteUrl();

  return (
    <>
      <JsonLd data={[buildOrganizationSchema(siteUrl), buildWebSiteSchema(siteUrl)]} />
      <ProductCatalog initialData={initialData} />
    </>
  );
}
