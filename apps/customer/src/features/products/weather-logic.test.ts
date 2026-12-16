import { describe, expect, it } from "vitest";
import { classifyBienHoaWeather } from "./weather-logic";

describe("weather-logic", () => {
  it("classifies rainy WMO codes into RAINY mood suggesting hot food", () => {
    const res = classifyBienHoaWeather(28.4, 63, 88);
    expect(res.mood).toBe("RAINY");
    expect(res.temperatureC).toBe(28);
    expect(res.suggestedCategorySlug).toBe("do-an-quan-doi-tac");
  });

  it("classifies >=33C clear weather into HOT mood suggesting cold drinks", () => {
    const res = classifyBienHoaWeather(35.2, 1, 58);
    expect(res.mood).toBe("HOT");
    expect(res.temperatureC).toBe(35);
    expect(res.suggestedCategorySlug).toBe("nuoc-uong-giai-khat");
  });

  it("classifies mild clear weather into PLEASANT mood", () => {
    const res = classifyBienHoaWeather(29.1, 2, 70);
    expect(res.mood).toBe("PLEASANT");
  });
});
