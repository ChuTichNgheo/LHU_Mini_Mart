import { describe, expect, it } from "vitest";
import {
  BLOG_CATEGORIES,
  extractTocItems,
  parseSafeMarkdownBlocks,
} from "./blog-constants";

describe("blog-constants", () => {
  it("has exactly 4 SEO categories matching 4x5 = 20 posts architecture", () => {
    expect(BLOG_CATEGORIES).toHaveLength(4);
  });

  it("parses headings, bullet lists, and paragraphs safely without HTML injection", () => {
    const blocks = parseSafeMarkdownBlocks("## Tiêu đề\n\nĐoạn văn\n- Mục 1\n- Mục 2");
    expect(blocks).toEqual([
      { type: "h2", text: "Tiêu đề" },
      { type: "p", text: "Đoạn văn" },
      { type: "ul", items: ["Mục 1", "Mục 2"] },
    ]);
  });

  it("parses Shoppable [[product:slug]] shortcode and extracts TOC items", () => {
    const blocks = parseSafeMarkdownBlocks(
      "## 1. Cơm tấm Cô A\n\n[[product:com-tam-suon-bi-cha-co-a]]\n### Ghi chú thêm"
    );
    expect(blocks).toContainEqual({
      type: "product_embed",
      productSlug: "com-tam-suon-bi-cha-co-a",
    });

    const toc = extractTocItems(blocks);
    expect(toc).toHaveLength(2);
    expect(toc[0]).toEqual({ id: "1-com-tam-co-a", text: "1. Cơm tấm Cô A", level: 2 });
  });
});
