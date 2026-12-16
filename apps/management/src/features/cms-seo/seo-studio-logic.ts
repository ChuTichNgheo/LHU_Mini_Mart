export interface SerpEvaluation {
  titleLength: number;
  descriptionLength: number;
  titleStatus: "SHORT" | "OPTIMAL" | "LONG";
  descriptionStatus: "SHORT" | "OPTIMAL" | "LONG";
  score: number;
}

/**
 * Chấm điểm nhanh SEO Google SERP cho tiêu đề & mô tả (Title 30–60 ký tự, Description 100–160 ký tự).
 */
export function evaluateSerpMeta(title: string, description: string): SerpEvaluation {
  const tLen = title.trim().length;
  const dLen = description.trim().length;

  const titleStatus: SerpEvaluation["titleStatus"] =
    tLen < 30 ? "SHORT" : tLen <= 60 ? "OPTIMAL" : "LONG";
  const descriptionStatus: SerpEvaluation["descriptionStatus"] =
    dLen < 100 ? "SHORT" : dLen <= 160 ? "OPTIMAL" : "LONG";

  let score = 40;
  if (titleStatus === "OPTIMAL") score += 30;
  else if (tLen >= 15) score += 15;
  if (descriptionStatus === "OPTIMAL") score += 30;
  else if (dLen >= 50) score += 15;

  return {
    titleLength: tLen,
    descriptionLength: dLen,
    titleStatus,
    descriptionStatus,
    score,
  };
}

/**
 * Chèn shortcode Shoppable Blog `[[product:slug]]` chuẩn sạch vào cuối nội dung Markdown.
 */
export function insertProductShortcode(markdown: string, slug: string): string {
  const cleanSlug = slug.trim().replace(/[^a-zA-Z0-9-]/g, "");
  if (!cleanSlug) return markdown;
  const tag = `[[product:${cleanSlug}]]`;
  const trimmed = markdown.trimEnd();
  return trimmed ? `${trimmed}\n\n${tag}\n` : `${tag}\n`;
}
