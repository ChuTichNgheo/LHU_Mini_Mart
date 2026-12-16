import { createLhuApiClient } from "@lhu-mini-mart/api-client";
import type {
  BlogCategorySlug,
  BlogPostDetail,
  BlogPostSummary,
} from "@lhu-mini-mart/shared-types";

function getServerApiClient() {
  return createLhuApiClient({
    baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000",
  });
}

export async function fetchBlogPostsSafe(params?: {
  category_slug?: BlogCategorySlug;
  q?: string;
}): Promise<{ posts: BlogPostSummary[]; offline: boolean }> {
  try {
    const posts = await getServerApiClient().listBlogPosts(params);
    return { posts, offline: false };
  } catch {
    return { posts: [], offline: true };
  }
}

export async function fetchBlogPostSafe(slug: string): Promise<BlogPostDetail | null> {
  try {
    return await getServerApiClient().getBlogPost(slug);
  } catch {
    return null;
  }
}
