import { describe, expect, it } from "vitest";
import {
  dateKeyAtOffset,
  isDateKey,
  isTimezoneOffset,
  shiftDateKey,
  startOfDateKey,
} from "./date-key";

describe("date keys", () => {
  it("accepts real calendar days only", () => {
    expect(isDateKey("2028-02-29")).toBe(true);
    for (const value of ["2026-02-29", "2026-13-01", "2026-1-1", "0026-01-01", "", "today"]) {
      expect(isDateKey(value)).toBe(false);
    }
  });

  it("shifts across month, year, and leap-day boundaries", () => {
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateKey("2028-03-01", -1)).toBe("2028-02-29");
    expect(shiftDateKey("0999-12-30", 1)).toBe("0999-12-31");
  });

  it("maps between instants and local days at an offset", () => {
    expect(dateKeyAtOffset(new Date("2026-06-16T03:00:00.000Z"), 300)).toBe("2026-06-15");
    expect(startOfDateKey("2026-06-15", 300).toISOString()).toBe("2026-06-15T05:00:00.000Z");
    expect(startOfDateKey("2026-06-15", -540).toISOString()).toBe("2026-06-14T15:00:00.000Z");
  });

  it("bounds offsets to whole minutes within 14 hours of UTC", () => {
    expect(isTimezoneOffset(-840)).toBe(true);
    expect(isTimezoneOffset(840)).toBe(true);
    for (const value of [841, -841, 1.5, Number.NaN, "300", undefined]) {
      expect(isTimezoneOffset(value)).toBe(false);
    }
  });
});
