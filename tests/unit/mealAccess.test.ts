import { describe, expect, it } from "vitest";
import {
  DAY_IDS,
  attendanceDay,
  categoryPidRegex,
  dayForDate,
  dayLabel,
  daySlots,
  isCategory,
  isDay,
  isGated,
  slotDay,
} from "@/lib/mealAccess";

describe("conference days", () => {
  it("derives days from the meal slots", () => {
    expect(DAY_IDS).toEqual(["D1", "D2", "D3"]);
    expect(slotDay("D2_DINNER")).toBe("D2");
    expect(daySlots("D2")).toEqual(["D2_LUNCH", "D2_DINNER"]);
    expect(daySlots("D9")).toEqual([]);
    expect(dayLabel("D3")).toBe("Day 3");
  });

  it("validates day ids", () => {
    expect(isDay("D1")).toBe(true);
    for (const bad of ["D4", "d1", "", null, 1, "D1_LUNCH"]) expect(isDay(bad)).toBe(false);
  });

  it("maps an IST date to its conference day", () => {
    expect(dayForDate(new Date("2027-01-06T08:00:00+05:30"))).toBe("D1");
    expect(dayForDate(new Date("2027-01-07T23:30:00+05:30"))).toBe("D2");
    // 00:30 IST on Jan 8 is still Jan 7 in UTC: must use the IST date
    expect(dayForDate(new Date("2027-01-08T00:30:00+05:30"))).toBe("D3");
    expect(dayForDate(new Date("2026-12-14T12:00:00+05:30"))).toBeNull();
  });

  it("uses today's day for attendance, else the live meal's day", () => {
    expect(attendanceDay("D3_LUNCH", new Date("2027-01-06T09:00:00+05:30"))).toBe("D1");
    expect(attendanceDay("D2_DINNER", new Date("2026-12-14T09:00:00+05:30"))).toBe("D2");
    expect(attendanceDay(null, new Date("2026-12-14T09:00:00+05:30"))).toBe("D1");
  });
});

describe("attendance category", () => {
  it("knows the configured categories", () => {
    expect(isCategory("KNS")).toBe(true);
    expect(isCategory("XYZ")).toBe(false);
    expect(isCategory(null)).toBe(false);
  });

  it("gates anyone holding the category in any PID", () => {
    expect(isGated(["ICAA27_KNS_001"], "KNS")).toBe(true);
    expect(isGated(["ICAA27_AUT_001", "ICAA27_KNS_002"], "KNS")).toBe(true);
    expect(isGated(["ICAA27_AUT_001"], "KNS")).toBe(false);
    expect(isGated(["ICAA27_KNS_001"], null)).toBe(false);
    expect(isGated(undefined, "KNS")).toBe(false);
    // malformed PID never counts
    expect(isGated(["ICAA27_KNS_1"], "KNS")).toBe(false);
  });

  it("matches PIDs of exactly that category in the database filter", () => {
    const rx = categoryPidRegex("KNS");
    expect(rx.test("ICAA27_KNS_123")).toBe(true);
    expect(rx.test("ICAA27_KNSX_123")).toBe(false);
    expect(rx.test("ICAA27_GPC_123")).toBe(false);
    expect(rx.test("XICAA27_KNS_123")).toBe(false);
  });
});
