import { createLhuApiClient } from "@lhu-mini-mart/api-client";
import type {
  BlogCategorySlug,
  BlogPostDetail,
  BlogPostSummary,
} from "@lhu-mini-mart/shared-types";
import { createIsrFetch } from "@/lib/seo-server";
import { withServerCache } from "@/lib/server-cache";

function getServerApiClient() {
  return createLhuApiClient({
    baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000",
    fetchImpl: createIsrFetch(60),
  });
}

export async function fetchBlogPostsSafe(params?: {
  category_slug?: BlogCategorySlug;
  q?: string;
}): Promise<{ posts: BlogPostSummary[]; offline: boolean }> {
  const key = `blog:list:${params?.category_slug ?? "all"}:${params?.q ?? ""}`;
  return withServerCache(key, async () => {
    try {
      const posts = await getServerApiClient().listBlogPosts(params);
      return { posts, offline: false };
    } catch {
      return { posts: [], offline: true };
    }
  });
}

export async function fetchBlogPostSafe(slug: string): Promise<BlogPostDetail | null> {
  return withServerCache(`blog:detail:${slug}`, async () => {
    try {
      return await getServerApiClient().getBlogPost(slug);
    } catch {
      return null;
    }
  });
}
