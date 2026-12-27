import { describe, expect, it } from "vitest";
import {
  formatCaptureTime,
  formatExpiry,
  isExpiringSoon,
} from "@/lib/drafts/format-draft-time";

const now = new Date(2026, 11, 26, 15).getTime();
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();

describe("draft times", () => {
  it("adds the weekday only once a capture is from another day", () => {
    expect(formatCaptureTime(at(26, 9, 5), now)).toMatch(/^9:05\sAM$/);
    expect(formatCaptureTime(at(24, 9, 5), now)).toMatch(/^Thu.*9:05\sAM$/);
  });

  it("names the day a draft expires", () => {
    expect(formatExpiry(at(26, 23, 59), now)).toBe("Expires today");
    expect(formatExpiry(at(27, 0), now)).toBe("Expires tomorrow");
    expect(formatExpiry(at(31, 9), now)).toBe("Expires Thu, Dec 31");
  });

  it("points out drafts with less than two days left", () => {
    expect(isExpiringSoon(at(26, 16), now)).toBe(true);
    expect(isExpiringSoon(at(27, 23), now)).toBe(true);
    expect(isExpiringSoon(at(28, 0), now)).toBe(false);
  });
});
