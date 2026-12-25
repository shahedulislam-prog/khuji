import { describe, it, expect } from "vitest";
import {
  buildAndValidateWeeklyRanges,
  getDhakaTimeParts,
  isOpenInOverrideShifts,
} from "@/modules/directory/hours";

describe("Dhaka Business Hours Engine (int4range + Jumma + Ramadan Overrides)", () => {
  it("supports Friday Jumma split shifts cleanly without overlaps", () => {
    const ranges = buildAndValidateWeeklyRanges([
      { dayOfWeek: 5, openTime: "09:00", closeTime: "12:30" },
      { dayOfWeek: 5, openTime: "14:30", closeTime: "22:00" },
    ]);
    expect(ranges.map((r) => r.literal)).toEqual(["[7740,7950)", "[8070,8520)"]);
  });

  it("splits Saturday midnight wrap-around (Sat 18:00 -> Sun 02:00) into two valid [0,10080) ranges", () => {
    const ranges = buildAndValidateWeeklyRanges([
      { dayOfWeek: 6, openTime: "18:00", closeTime: "02:00" },
    ]);
    expect(ranges.map((r) => r.literal)).toEqual(["[0,120)", "[9720,10080)"]);
  });

  it("rejects overlapping shifts before hitting PostgreSQL EXCLUDE GIST", () => {
    expect(() =>
      buildAndValidateWeeklyRanges([
        { dayOfWeek: 1, openTime: "10:00", closeTime: "16:00" },
        { dayOfWeek: 1, openTime: "15:30", closeTime: "22:00" },
      ])
    ).toThrow(/Overlapping business hours/);
  });

  it("handles overnight Ramadan Iftar-to-Sehri override shifts (17:30 -> 03:30)", () => {
    const shifts = [{ open: "17:30", close: "03:30" }];
    // 23:00 Dhaka -> Open
    expect(isOpenInOverrideShifts(23 * 60, false, shifts)).toBe(true);
    // 02:15 Dhaka (Sehri) -> Open
    expect(isOpenInOverrideShifts(2 * 60 + 15, false, shifts)).toBe(true);
    // 14:00 Dhaka (Afternoon fasting) -> Closed
    expect(isOpenInOverrideShifts(14 * 60, false, shifts)).toBe(false);
    // Eid closed override -> Always closed
    expect(isOpenInOverrideShifts(20 * 60, true, shifts)).toBe(false);
  });

  it("converts UTC timestamps accurately to Asia/Dhaka (UTC+6)", () => {
    // 2026-12-25 18:30:00Z = 2026-12-26 00:30:00 Asia/Dhaka (Saturday)
    const parts = getDhakaTimeParts(new Date("2026-12-25T18:30:00.000Z"));
    expect(parts.isoDate).toBe("2026-12-26");
    expect(parts.dayOfWeek).toBe(6);
    expect(parts.minuteOfDay).toBe(30);
  });
});
