import { describe, expect, it } from "vitest";
import { CATEGORY_VISUAL_TOKENS, resolveCategoryVisual } from "./category-tokens";

describe("resolveCategoryVisual", () => {
  it("maps all 4 core industries consistently with Royal Blue minimalist tokens", () => {
    expect(resolveCategoryVisual("do-an-trua").key).toBe("FOOD");
    expect(resolveCategoryVisual("nuoc-uong").key).toBe("DRINK");
    expect(resolveCategoryVisual("do-an-vat").key).toBe("SNACK");
    expect(resolveCategoryVisual("do-dung-hoc-tap").key).toBe("STATIONERY");

    for (const token of Object.values(CATEGORY_VISUAL_TOKENS)) {
      expect(token.iconColorClass).toContain("#0A4396");
      expect(token.ctaBgClass).toContain("#0A4396");
      expect(token.surfaceClass).toBe("bg-[#F5F7FA]");
    }
  });
});
