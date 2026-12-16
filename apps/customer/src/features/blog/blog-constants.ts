import type { BlogCategorySlug } from "@lhu-mini-mart/shared-types";

export interface BlogCategoryMeta {
  slug: BlogCategorySlug;
  label: string;
  description: string;
}

export const BLOG_CATEGORIES: readonly BlogCategoryMeta[] = [
  {
    slug: "an-gi-quanh-lhu",
    label: "Ăn gì quanh LHU",
    description: "Gợi ý quán ngon giá gốc sinh viên quanh các cơ sở Đại học Lạc Hồng.",
  },
  {
    slug: "goc-hoc-tap-mua-thi",
    label: "Góc Học tập & Mùa thi",
    description: "Mẹo ôn thi, danh sách đồ dùng học tập cần thiết và tiếp sức mùa thi.",
  },
  {
    slug: "do-an-vat-nuoc-uong",
    label: "Đồ ăn vặt & Nước uống",
    description: "Xu hướng đồ ăn vặt, trà sữa, nước giải khát được sinh viên LHU yêu thích.",
  },
  {
    slug: "cam-nang-lhu-mini-mart",
    label: "Cẩm nang LHU Mini Mart",
    description: "Hướng dẫn đặt đơn 4 chạm, nhận hàng tại trạm ngăn A–F và ưu đãi thành viên.",
  },
] as const;

export function getBlogCategoryLabel(slug: BlogCategorySlug): string {
  return BLOG_CATEGORIES.find((c) => c.slug === slug)?.label ?? slug;
}

export interface MarkdownBlock {
  type: "h2" | "h3" | "ul" | "p" | "product_embed";
  text?: string;
  items?: string[];
  productSlug?: string;
}

export interface BlogTocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 64);
}

export function extractTocItems(blocks: MarkdownBlock[]): BlogTocItem[] {
  const toc: BlogTocItem[] = [];
  for (const block of blocks) {
    if ((block.type === "h2" || block.type === "h3") && block.text) {
      toc.push({
        id: slugifyHeading(block.text),
        text: block.text,
        level: block.type === "h2" ? 2 : 3,
      });
    }
  }
  return toc;
}

const PRODUCT_SHORTCODE_RE = /^\[\[product:([a-z0-9-]+)\]\]$/i;

/** Parse Markdown an toàn thành block thuần JSX, hỗ trợ Shoppable [[product:slug]]. */
export function parseSafeMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let listBuffer: string[] = [];

  const flushList = () => {
    if (listBuffer.length > 0) {
      blocks.push({ type: "ul", items: listBuffer });
      listBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const embedMatch = PRODUCT_SHORTCODE_RE.exec(line);
    if (embedMatch) {
      flushList();
      blocks.push({ type: "product_embed", productSlug: embedMatch[1].toLowerCase() });
      continue;
    }

    if (line.startsWith("### ")) {
      flushList();
      blocks.push({ type: "h3", text: line.slice(4).trim() });
    } else if (line.startsWith("## ")) {
      flushList();
      blocks.push({ type: "h2", text: line.slice(3).trim() });
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      listBuffer.push(line.slice(2).trim());
    } else {
      flushList();
      blocks.push({ type: "p", text: line });
    }
  }
  flushList();

  return blocks;
}
