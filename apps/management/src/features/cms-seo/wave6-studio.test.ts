import { describe, expect, it } from "vitest";
import { SANDBOX_SETTLEMENTS } from "../../lib/sandbox-data";
import { buildSettlementCsv } from "../finance/finance-export";
import { evaluateSerpMeta, insertProductShortcode } from "./seo-studio-logic";

describe("wave6 studio & finance utilities", () => {
  it("evaluates Google SERP meta lengths accurately", () => {
    const optimal = evaluateSerpMeta(
      "Top 5 món cơm trưa dưới 30k gần Cơ sở 3 ĐH Lạc Hồng",
      "Tổng hợp 5 món cơm trưa giá gốc tại quán quanh Cơ sở 3 LHU Biên Hòa, đặt trước 11:30 nhận ngay tại trạm ngăn A–F chỉ 3k ship."
    );
    expect(optimal.titleStatus).toBe("OPTIMAL");
    expect(optimal.descriptionStatus).toBe("OPTIMAL");
    expect(optimal.score).toBe(100);

    const short = evaluateSerpMeta("Cơm", "Ngắn");
    expect(short.titleStatus).toBe("SHORT");
    expect(short.descriptionStatus).toBe("SHORT");
  });

  it("inserts clean [[product:slug]] shoppable shortcodes", () => {
    const out = insertProductShortcode("## Mục 1", "com-tam-suon-bi-cha");
    expect(out).toContain("[[product:com-tam-suon-bi-cha]]");
  });

  it("builds UTF-8 BOM CSV for Excel settlement export", () => {
    const csv = buildSettlementCsv(SANDBOX_SETTLEMENTS);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Ten_Quan,Doanh_Thu_Gop_VND");
    expect(csv.split("\n").length).toBe(SANDBOX_SETTLEMENTS.length + 1);
  });
});
