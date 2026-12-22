import type { BlogPostDetail, Product } from "@lhu-mini-mart/shared-types";
import { ArrowLeft, Clock, List, Tag } from "lucide-react";
import Link from "next/link";
import {
  extractTocItems,
  getBlogCategoryLabel,
  parseSafeMarkdownBlocks,
  slugifyHeading,
} from "@/features/blog/blog-constants";
import { BlogFlagGate } from "@/features/blog/blog-flag-gate";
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
    <BlogFlagGate>
      <article className="mx-auto max-w-3xl space-y-5">
        <Link
          href="/blog"
          className="touch-target inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A4396] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          Quay lại Cẩm nang LHU
        </Link>

        <header className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-[#EBF3FF] px-3 py-1 text-[#0A4396]">
              {getBlogCategoryLabel(post.category_slug)}
            </span>
            <span className="inline-flex items-center gap-1 text-[#64748B]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {post.reading_time_minutes} phút đọc
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-bold leading-tight text-[#111827] sm:text-3xl">
            {post.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#64748B] sm:text-base">{post.excerpt}</p>
          {resolvedCover ? (
            <figure className="mt-4 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
              <img
                src={resolvedCover}
                alt={post.title}
                width={1200}
                height={675}
                fetchPriority="high"
                className="aspect-[16/9] w-full object-cover"
              />
              <figcaption className="border-t border-[#E5E7EB] px-3.5 py-2 text-xs text-[#64748B]">
                Nguồn ảnh: <span className="font-semibold text-[#111827]">{post.cover_image_credit}</span>
              </figcaption>
            </figure>
          ) : (
            <p className="mt-3 text-xs text-[#64748B]">
              Nguồn: <span className="font-semibold text-[#111827]">{post.cover_image_credit}</span>
            </p>
          )}
        </header>

        {toc.length > 0 && (
          <nav
            aria-label="Mục lục bài viết"
            className="rounded-2xl border border-[#E5E7EB] bg-white p-4"
          >
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#111827]">
              <List className="h-4 w-4 text-[#0A4396]" />
              Mục lục nhanh
            </p>
            <ul className="mt-2 space-y-1.5 text-xs font-medium text-[#64748B]">
              {toc.map((item) => (
                <li key={item.id} className={item.level === 3 ? "pl-4" : ""}>
                  <a href={`#${item.id}`} className="hover:text-[#0A4396] hover:underline">
                    {item.text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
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
                  className="scroll-mt-20 pt-2 text-xl font-bold text-[#111827]"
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
                  className="scroll-mt-20 pt-1 text-lg font-semibold text-[#111827]"
                >
                  {block.text}
                </h3>
              );
            }
            if (block.type === "ul") {
              return (
                <ul
                  key={idx}
                  className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#64748B]"
                >
                  {block.items?.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              );
            }
            return (
              <p key={idx} className="text-sm leading-relaxed text-[#64748B]">
                {block.text}
              </p>
            );
          })}

          {post.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-4">
              <Tag className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
              {post.tags.map((t) => (
                <span
                  key={t}
                  className="rounded-lg border border-[#E5E7EB] bg-[#F5F7FA] px-2.5 py-1 text-xs font-medium text-[#64748B]"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>

        {faqs.length > 0 && (
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#111827]">Câu hỏi thường gặp</h2>
            <div className="mt-3 space-y-2.5">
              {faqs.map((faq) => (
                <div
                  key={faq.question}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5"
                >
                  <h3 className="text-sm font-bold text-[#111827]">{faq.question}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{faq.answer}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {post.related_posts.length > 0 && (
          <section aria-labelledby="related-posts-heading" className="space-y-3">
            <h2 id="related-posts-heading" className="text-base font-bold text-[#111827]">
              Bài viết liên quan
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {post.related_posts.map((rel) => (
                <Link
                  key={rel.id}
                  href={`/blog/${rel.slug}`}
                  className="rounded-2xl border border-[#E5E7EB] bg-white p-4 transition hover:border-[#0A4396]"
                >
                  <span className="text-xs font-semibold text-[#0A4396]">
                    {getBlogCategoryLabel(rel.category_slug)}
                  </span>
                  <p className="mt-1 text-sm font-bold text-[#111827]">{rel.title}</p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>
    </BlogFlagGate>
  );
}
