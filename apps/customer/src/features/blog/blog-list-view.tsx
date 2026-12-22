import type { BlogCategorySlug, BlogPostSummary } from "@lhu-mini-mart/shared-types";
import { BookOpen, Clock, Search, X } from "lucide-react";
import Link from "next/link";
import { BLOG_CATEGORIES, getBlogCategoryLabel } from "@/features/blog/blog-constants";
import { BlogFlagGate } from "@/features/blog/blog-flag-gate";
import { FALLBACK_BLOG_DETAILS } from "@/features/products/fallback-catalog-data";

interface BlogListViewProps {
  posts: BlogPostSummary[];
  activeCategory?: BlogCategorySlug;
  query?: string;
  offline: boolean;
}

function buildBlogHref(category?: BlogCategorySlug, query?: string): string {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (query?.trim()) params.set("q", query.trim());
  const qs = params.toString();
  return qs ? `/blog?${qs}` : "/blog";
}

export function BlogListView({
  posts,
  activeCategory,
  query,
  offline,
}: BlogListViewProps) {
  const effectivePosts = offline
    ? FALLBACK_BLOG_DETAILS.filter((p) => {
        if (activeCategory && p.category_slug !== activeCategory) return false;
        if (query?.trim()) {
          const q = query.trim().toLowerCase();
          return `${p.title} ${p.excerpt} ${p.tags.join(" ")}`.toLowerCase().includes(q);
        }
        return true;
      })
    : posts;

  return (
    <BlogFlagGate>
      <div className="space-y-4">
        <header className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A4396]">
            <BookOpen className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
            Cẩm nang Sinh viên LHU
          </div>

          <h1 className="mt-1.5 text-xl font-bold leading-snug text-[#111827] sm:text-2xl">
            Ăn uống, Học tập &amp; Mẹo hay quanh ĐH Lạc Hồng
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#64748B] sm:text-sm">
            Kinh nghiệm ăn ngon giá gốc, chuẩn bị mùa thi và đặt đồ nhanh tại 9 cơ sở.
          </p>

          <form action="/blog" method="get" className="mt-4 flex gap-2">
            {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                name="q"
                defaultValue={query ?? ""}
                placeholder="Tìm cơm trưa, phòng thi, trạm A–F..."
                className="h-10 w-full rounded-full border border-[#E5E7EB] bg-[#F5F7FA] pl-10 pr-3 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="touch-target h-10 shrink-0 rounded-full bg-[#0A4396] px-5 text-sm font-semibold text-white transition hover:bg-[#08357A]"
            >
              Tìm
            </button>
          </form>

          {query?.trim() && (
            <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-[#64748B]">
              <span>
                Đang tìm theo từ khóa:{" "}
                <strong className="text-[#111827]">&ldquo;{query.trim()}&rdquo;</strong>
              </span>
              <Link
                href={buildBlogHref(activeCategory)}
                className="inline-flex items-center gap-1 font-semibold text-[#0A4396] hover:underline"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Xóa từ khóa
              </Link>
            </div>
          )}

          <div className="no-scrollbar -mx-5 mt-3.5 flex items-center gap-2 overflow-x-auto px-5 pb-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
            <Link
              href={buildBlogHref(undefined, query)}
              className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition ${
                !activeCategory
                  ? "border-[#0A4396] bg-[#0A4396] text-white"
                  : "border-[#E5E7EB] bg-white text-[#64748B] hover:border-[#0A4396] hover:text-[#0A4396]"
              }`}
            >
              Tất cả
            </Link>
            {BLOG_CATEGORIES.map((cat) => {
              const active = activeCategory === cat.slug;
              return (
                <Link
                  key={cat.slug}
                  href={buildBlogHref(cat.slug, query)}
                  className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition ${
                    active
                      ? "border-[#0A4396] bg-[#0A4396] text-white"
                      : "border-[#E5E7EB] bg-white text-[#64748B] hover:border-[#0A4396] hover:text-[#0A4396]"
                  }`}
                >
                  {cat.label}
                </Link>
              );
            })}
          </div>
        </header>

        {effectivePosts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center">
            <p className="text-sm font-bold text-[#111827]">Chưa có bài viết phù hợp</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Hãy thử từ khóa khác hoặc xem tất cả chuyên mục.
            </p>
            {(activeCategory || query) && (
              <Link
                href="/blog"
                className="mt-4 inline-flex h-9 items-center rounded-full bg-[#EBF3FF] px-4 text-xs font-semibold text-[#0A4396] hover:bg-[#0A4396] hover:text-white transition"
              >
                Xem tất cả bài viết
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {effectivePosts.map((post) => (
              <article
                key={post.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 transition hover:border-[#0A4396]/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-[#EBF3FF] px-2.5 py-0.5 text-[#0A4396]">
                      {getBlogCategoryLabel(post.category_slug)}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[#64748B]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {post.reading_time_minutes} phút
                    </span>
                  </div>

                  <h2 className="mt-2.5 text-base font-bold leading-snug text-[#111827] sm:text-lg">
                    <Link href={`/blog/${post.slug}`} className="hover:text-[#0A4396]">
                      {post.title}
                    </Link>
                  </h2>
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#64748B] sm:text-sm">
                    {post.excerpt}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-xs">
                  <span className="truncate text-[#64748B]">{post.cover_image_credit}</span>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="shrink-0 font-semibold text-[#0A4396] hover:underline"
                  >
                    Đọc tiếp →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </BlogFlagGate>
  );
}
