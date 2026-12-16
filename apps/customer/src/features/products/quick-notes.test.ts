import { describe, expect, it } from "vitest";
import {
  buildCombinedNote,
  resolveDefaultQuickNotes,
  toggleQuickNote,
} from "./quick-notes";

describe("quick-notes helpers", () => {
  it("toggles chips on and off cleanly", () => {
    let chips = toggleQuickNote([], "Không hành");
    chips = toggleQuickNote(chips, "Ít cơm");
    expect(chips).toEqual(["Không hành", "Ít cơm"]);

    chips = toggleQuickNote(chips, "Không hành");
    expect(chips).toEqual(["Ít cơm"]);
  });

  it("deduplicates and truncates combined note to 200 chars", () => {
    const combined = buildCombinedNote(["Không hành", "Ít cơm"], "không hành");
    expect(combined).toBe("Không hành · Ít cơm");

    const veryLong = buildCombinedNote(["Không hành"], "A".repeat(250));
    expect(veryLong.length).toBeLessThanOrEqual(200);
  });

  it("falls back to sensible defaults by source type", () => {
    expect(resolveDefaultQuickNotes("PARTNER_FOOD", [])).toContain("Không hành");
    expect(resolveDefaultQuickNotes("LHU_RETAIL")).toContain("Giao kèm túi");
    expect(resolveDefaultQuickNotes("PARTNER_FOOD", ["Ít đá"])).toEqual(["Ít đá"]);
  });
});
