import { describe, expect, it } from "vitest";
import { resolveCategoryVisual } from "./category-tokens";

describe("resolveCategoryVisual", () => {
  it("maps all 4 core industries consistently", () => {
    expect(resolveCategoryVisual("do-an-trua").key).toBe("FOOD");
    expect(resolveCategoryVisual("nuoc-uong").key).toBe("DRINK");
    expect(resolveCategoryVisual("do-an-vat").key).toBe("SNACK");
    expect(resolveCategoryVisual("do-dung-hoc-tap").key).toBe("STATIONERY");
  });
});
