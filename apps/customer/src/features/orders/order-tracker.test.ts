import { describe, expect, it } from "vitest";
import { getMeetupTrackerStep, getStationTrackerStep } from "./order-tracker";

describe("order-tracker", () => {
  it("maps 5 station tracker steps accurately", () => {
    expect(getStationTrackerStep("PENDING_PAYMENT")).toBe(0);
    expect(getStationTrackerStep("CONFIRMED")).toBe(0);
    expect(getStationTrackerStep("PREPARING")).toBe(1);
    expect(getStationTrackerStep("COLLECTING")).toBe(2);
    expect(getStationTrackerStep("AT_STATION")).toBe(3);
    expect(getStationTrackerStep("FALLBACK_DROPPED")).toBe(3);
    expect(getStationTrackerStep("COMPLETED")).toBe(4);
    expect(getStationTrackerStep("CANCELLED")).toBe(-1);
  });

  it("maps 3 CAMPUS_MEETUP tracker steps with 2-way confirmation", () => {
    expect(getMeetupTrackerStep("CONFIRMED", false, false)).toBe(0);
    expect(getMeetupTrackerStep("CONFIRMED", true, false)).toBe(1);
    expect(getMeetupTrackerStep("CONFIRMED", true, true)).toBe(2);
    expect(getMeetupTrackerStep("COMPLETED", true, true)).toBe(2);
    expect(getMeetupTrackerStep("CANCELLED", false, false)).toBe(-1);
  });
});
