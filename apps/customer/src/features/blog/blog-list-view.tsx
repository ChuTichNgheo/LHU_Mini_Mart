import type { BlogCategorySlug, BlogPostSummary } from "@lhu-mini-mart/shared-types";
import { BookOpen, Clock, Search } from "lucide-react";
import Link from "next/link";
import { BLOG_CATEGORIES, getBlogCategoryLabel } from "@/features/blog/blog-constants";

interface BlogListViewProps {
  posts: BlogPostSummary[];
  activeCategory?: BlogCategorySlug;
  query?: string;
  offline: boolean;
}

const PREVIEW_POSTS: BlogPostSummary[] = [
  {
    id: "preview-1",
    slug: "top-quan-com-trua-gia-goc-quanh-cs3-lhu",
    title: "Top 5 quán cơm trưa giá gốc dưới 30k quanh Cơ sở 3 ĐH Lạc Hồng",
    excerpt:
      "Tổng hợp các quán cơm tấm, cơm gà, bún thịt nướng ngon – sạch – 0% đội giá, nhận gọn tại trạm ngăn A–F lúc 12h trưa.",
    category_slug: "an-gi-quanh-lhu",
    cover_image_url: "",
    cover_image_credit: "Nhóm LHU Mini Mart tự chụp",
    status: "PUBLISHED",
    reading_time_minutes: 4,
    published_at: "2026-12-01T04:00:00Z",
  },
  {
    id: "preview-2",
    slug: "checklist-do-dung-phong-thi-trac-nghiem-lhu",
    title: "Checklist đồ dùng phòng thi trắc nghiệm: Bút chì 2B, tẩy & giấy A4",
    excerpt:
      "Đừng để sát giờ thi mới phát hiện hết mực! Xem ngay bộ cứu nguy phòng thi giao nhanh từ kho LHU Mini Mart.",
    category_slug: "goc-hoc-tap-mua-thi",
    cover_image_url: "",
    cover_image_credit: "Nhóm LHU Mini Mart tự chụp",
    status: "PUBLISHED",
    reading_time_minutes: 3,
    published_at: "2026-12-03T04:00:00Z",
  },
  {
    id: "preview-3",
    slug: "combo-an-vat-nuoc-uong-hoc-nhom-thu-vien",
    title: "Gợi ý combo đồ ăn vặt & trà đào cam sả cho buổi học nhóm tại thư viện",
    excerpt:
      "Chia nhóm đặt chung 1 đợt ship chỉ từ 3.000đ, vừa tiết kiệm vừa tiếp năng lượng xuyên chiều không cần ra cổng.",
    category_slug: "do-an-vat-nuoc-uong",
    cover_image_url: "",
    cover_image_credit: "Nhóm LHU Mini Mart tự chụp",
    status: "PUBLISHED",
    reading_time_minutes: 3,
    published_at: "2026-12-05T04:00:00Z",
  },
  {
    id: "preview-4",
    slug: "huong-dan-nhan-hang-ma-4-ky-tu-tram-a-f",
    title: "Hướng dẫn đặt đồ 4 chạm & nhận hàng bằng mã 4 ký tự tại trạm A–F",
    excerpt:
      "Cách đọc mã nhận kiểu B482 bảo mật tuyệt đối không lộ MSSV, cùng quy trình giao điểm dự phòng khi bạn kẹt tiết học.",
    category_slug: "cam-nang-lhu-mini-mart",
    cover_image_url: "",
    cover_image_credit: "Nhóm LHU Mini Mart tự chụp",
    status: "PUBLISHED",
    reading_time_minutes: 2,
    published_at: "2026-12-07T04:00:00Z",
  },
];

export function BlogListView({
  posts,
  activeCategory,
  query,
  offline,
}: BlogListViewProps) {
  const effectivePosts = offline
    ? PREVIEW_POSTS.filter((p) => {
        if (activeCategory && p.category_slug !== activeCategory) return false;
        if (query?.trim()) {
          const q = query.trim().toLowerCase();
          return `${p.title} ${p.excerpt}`.toLowerCase().includes(q);
        }
        return true;
      })
    : posts;

  return (
    <div className="space-y-4">
      <header className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#C93F0C]">
            <BookOpen className="h-3.5 w-3.5 text-[#FF5A1F]" aria-hidden="true" />
            Cẩm nang Sinh viên LHU
          </div>
        </div>

        <h1 className="mt-1.5 text-xl font-extrabold leading-snug tracking-tight text-[#1C1E21] sm:text-2xl">
          Ăn uống, Học tập &amp; Mẹo hay quanh ĐH Lạc Hồng
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#5F6266] sm:text-sm">
          Kinh nghiệm ăn ngon giá gốc, chuẩn bị mùa thi và đặt đồ nhanh tại 9 cơ sở.
        </p>

        {/* Form tìm kiếm SSR qua GET /blog */}
        <form action="/blog" method="get" className="mt-3.5 flex gap-2">
          {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F6266]"
              aria-hidden="true"
            />
            <input
              type="search"
              name="q"
              defaultValue={query ?? ""}
              placeholder="Tìm cơm trưa, phòng thi, trạm A–F..."
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] pl-10 pr-3 text-sm text-[#1C1E21] placeholder:text-[#9CA3AF] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="touch-target h-11 shrink-0 rounded-xl bg-[#FF5A1F] px-4 text-sm font-bold text-white transition hover:bg-[#E04810]"
          >
            Tìm
          </button>
        </form>

        {/* 4 Chuyên mục vuốt ngang gọn gàng trên mobile */}
        <div className="no-scrollbar -mx-4 mt-3.5 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
          <Link
            href="/blog"
            className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-xs font-bold transition ${
              !activeCategory
                ? "border-[#FF5A1F] bg-[#FF5A1F] text-white"
                : "border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#1C1E21]"
            }`}
          >
            Tất cả
          </Link>
          {BLOG_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.slug;
            return (
              <Link
                key={cat.slug}
                href={`/blog?category=${cat.slug}`}
                className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-xs font-bold transition ${
                  active
                    ? "border-[#FF5A1F] bg-[#FF5A1F] text-white"
                    : "border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#1C1E21]"
                }`}
              >
                {cat.label}
              </Link>
            );
          })}
        </div>
      </header>

      {effectivePosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CFD1D4] bg-white p-8 text-center">
          <p className="text-sm font-extrabold text-[#1C1E21]">Chưa có bài viết phù hợp</p>
          <p className="mt-1 text-xs text-[#5F6266]">
            Hãy thử từ khóa khác hoặc xem tất cả chuyên mục.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {effectivePosts.map((post) => (
            <article
              key={post.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition hover:border-[#CFD1D4]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                  <span className="rounded-full bg-[#FFF1EB] px-2.5 py-0.5 text-[#C2410C]">
                    {getBlogCategoryLabel(post.category_slug)}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[#5F6266]">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {post.reading_time_minutes} phút
                  </span>
                </div>

                <h2 className="mt-2.5 text-base font-extrabold leading-snug text-[#1C1E21] sm:text-lg">
                  {offline ? (
                    <span>{post.title}</span>
                  ) : (
                    <Link href={`/blog/${post.slug}`} className="hover:text-[#D9410B]">
                      {post.title}
                    </Link>
                  )}
                </h2>
                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#5F6266] sm:text-sm">
                  {post.excerpt}
                </p>
              </div>

              <div className="mt-3.5 flex items-center justify-between border-t border-[#F1F3F5] pt-2.5 text-xs">
                <span className="truncate text-[#5F6266]">Ảnh: {post.cover_image_credit}</span>
                {offline ? (
                  <span className="shrink-0 font-bold text-[#9CA3AF]">Bản xem trước</span>
                ) : (
                  <Link
                    href={`/blog/${post.slug}`}
                    className="shrink-0 font-extrabold text-[#D9410B] hover:underline"
                  >
                    Đọc tiếp →
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
