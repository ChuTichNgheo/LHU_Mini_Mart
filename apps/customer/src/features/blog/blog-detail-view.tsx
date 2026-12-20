import type { BlogPostDetail, Product } from "@lhu-mini-mart/shared-types";
import { ArrowLeft, Clock, ListBullets, Tag } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import {
  extractTocItems,
  getBlogCategoryLabel,
  parseSafeMarkdownBlocks,
  slugifyHeading,
} from "@/features/blog/blog-constants";
import { ShoppableProductCard } from "@/features/blog/shoppable-product-card";
import type { FaqItem } from "@/lib/json-ld";

interface BlogDetailViewProps {
  post: BlogPostDetail;
  productsBySlug?: Record<string, Product>;
  faqs?: FaqItem[];
  coverImageUrl?: string | null;
}

export function BlogDetailView({
  post,
  productsBySlug = {},
  faqs = [],
  coverImageUrl,
}: BlogDetailViewProps) {
  const blocks = parseSafeMarkdownBlocks(post.content_markdown);
  const toc = extractTocItems(blocks);
  const resolvedCover = coverImageUrl ?? (post.cover_image_url || null);

  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <Link
        href="/blog"
        className="touch-target inline-flex items-center gap-1.5 text-xs font-bold text-[#D85A2A] hover:underline"
      >
        <ArrowLeft size={16} weight="bold" aria-hidden="true" />
        Quay lại Cẩm nang LHU
      </Link>

      <header className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="rounded-lg border border-[#F6DCA8] bg-[#FEF6E7] px-2.5 py-1 text-[#9A5E0A]">
            {getBlogCategoryLabel(post.category_slug)}
          </span>
          <span className="inline-flex items-center gap-1 text-[#52607A]">
            <Clock size={14} weight="duotone" aria-hidden="true" />
            {post.reading_time_minutes} phút đọc
          </span>
        </div>

        <h1 className="font-display mt-3 text-2xl font-extrabold leading-tight text-[#16213E] sm:text-3xl">
          {post.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#52607A] sm:text-base">{post.excerpt}</p>
        {resolvedCover ? (
          <figure className="mt-4 overflow-hidden rounded-2xl border border-[#D8E2EE] bg-white">
            <img
              src={resolvedCover}
              alt={post.title}
              width={1200}
              height={675}
              fetchPriority="high"
              className="aspect-[16/9] w-full object-cover"
            />
            <figcaption className="border-t border-[#E6DFD3] px-3.5 py-2 text-xs text-[#52607A]">
              Nguồn ảnh: <span className="font-semibold text-[#16213E]">{post.cover_image_credit}</span>
            </figcaption>
          </figure>
        ) : (
          <p className="mt-3 text-xs text-[#8492A6]">
            Nguồn ảnh: <span className="font-semibold text-[#52607A]">{post.cover_image_credit}</span>
          </p>
        )}
      </header>

      {/* Mục lục tự động (Auto TOC) */}
      {toc.length > 0 && (
        <nav
          aria-label="Mục lục bài viết"
          className="rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] p-4"
        >
          <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
            <ListBullets size={15} weight="duotone" className="text-[#D85A2A]" />
            Mục lục nhanh
          </p>
          <ul className="mt-2 space-y-1.5 text-xs font-semibold text-[#52607A]">
            {toc.map((item) => (
              <li key={item.id} className={item.level === 3 ? "pl-4" : ""}>
                <a href={`#${item.id}`} className="hover:text-[#D85A2A] hover:underline">
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {/* Nội dung bài viết + Shoppable Product Embeds */}
      <div className="clay-surface space-y-4 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-6">
        {blocks.map((block, idx) => {
          if (block.type === "product_embed" && block.productSlug) {
            const matched = productsBySlug[block.productSlug];
            if (!matched) return null;
            return <ShoppableProductCard key={`embed-${idx}`} product={matched} />;
          }
          if (block.type === "h2" && block.text) {
            return (
              <h2
                key={idx}
                id={slugifyHeading(block.text)}
                className="font-display scroll-mt-20 pt-2 text-xl font-extrabold text-[#16213E]"
              >
                {block.text}
              </h2>
            );
          }
          if (block.type === "h3" && block.text) {
            return (
              <h3
                key={idx}
                id={slugifyHeading(block.text)}
                className="font-display scroll-mt-20 pt-1 text-lg font-bold text-[#16213E]"
              >
                {block.text}
              </h3>
            );
          }
          if (block.type === "ul") {
            return (
              <ul
                key={idx}
                className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#52607A]"
              >
                {block.items?.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            );
          }
          return (
            <p key={idx} className="text-sm leading-relaxed text-[#52607A]">
              {block.text}
            </p>
          );
        })}

        {post.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#D8E2EE] pt-4">
            <Tag size={14} weight="duotone" className="text-[#52607A]" aria-hidden="true" />
            {post.tags.map((t) => (
              <span
                key={t}
                className="rounded-lg border border-[#D8E2EE] bg-white px-2.5 py-1 text-xs font-semibold text-[#52607A]"
              >
                #{t}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* FAQ cuối bài */}
      {faqs.length > 0 && (
        <section className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-6">
          <h2 className="font-display text-lg font-extrabold text-[#16213E]">
            Câu hỏi thường gặp
          </h2>
          <div className="mt-3 space-y-2.5">
            {faqs.map((faq) => (
              <div key={faq.question} className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5">
                <h3 className="font-display text-sm font-extrabold text-[#16213E]">
                  {faq.question}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#52607A]">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Liên kết nội bộ hữu ích cho sinh viên LHU */}
      <nav
        aria-label="Khám phá nhanh tại LHU Mini Mart"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 text-xs font-bold"
      >
        <span className="text-[#52607A]">Khám phá thêm:</span>
        <Link
          href="/"
          className="rounded-full border border-[#D8E2EE] bg-white px-3 py-1 text-[#16213E] transition hover:border-[#D85A2A] hover:text-[#D85A2A]"
        >
          Thực đơn giá gốc hôm nay
        </Link>
        <Link
          href="/co-so/3"
          className="rounded-full border border-[#D8E2EE] bg-white px-3 py-1 text-[#16213E] transition hover:border-[#D85A2A] hover:text-[#D85A2A]"
        >
          Trạm Cơ sở 3
        </Link>
        <Link
          href="/co-so/k"
          className="rounded-full border border-[#D8E2EE] bg-white px-3 py-1 text-[#16213E] transition hover:border-[#D85A2A] hover:text-[#D85A2A]"
        >
          Trạm KTX LHU
        </Link>
        <Link
          href="/huong-dan-mua-hang"
          className="rounded-full border border-[#D8E2EE] bg-white px-3 py-1 text-[#16213E] transition hover:border-[#D85A2A] hover:text-[#D85A2A]"
        >
          Hướng dẫn 4 chạm
        </Link>
      </nav>

      {/* Bài viết liên quan */}
      {post.related_posts.length > 0 && (
        <section aria-labelledby="related-posts-heading" className="space-y-3">
          <h2 id="related-posts-heading" className="font-display text-base font-extrabold text-[#16213E]">
            Bài viết liên quan
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {post.related_posts.map((rel) => (
              <Link
                key={rel.id}
                href={`/blog/${rel.slug}`}
                className="clay-surface rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 transition hover:border-[#D85A2A]"
              >
                <span className="text-[11px] font-bold text-[#D85A2A]">
                  {getBlogCategoryLabel(rel.category_slug)}
                </span>
                <p className="font-display mt-1 text-sm font-extrabold text-[#16213E]">
                  {rel.title}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
