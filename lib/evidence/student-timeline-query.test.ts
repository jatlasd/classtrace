import { describe, expect, it } from "vitest";
import {
  MAX_STUDENT_TIMELINE_TAGS,
  normalizeStudentTimelineFilters,
  normalizeStudentTimelineInput,
  studentTimelineFiltersKey,
} from "./student-timeline-query";

const empty = { query: "", tags: [] };

describe("student timeline normalization", () => {
  it("normalizes all supported filters with a separate offset at each boundary", () => {
    expect(normalizeStudentTimelineInput({
      page: 3,
      query: "  reading strategy  ",
      evidenceType: "Academic check-in",
      topic: "  decimal addition  ",
      tags: ["#Reading", " reading ", "Independent"],
      from: "2026-03-08",
      to: "2026-03-09",
      fromOffsetMinutes: 300,
      toOffsetMinutes: 240,
    })).toEqual({
      page: 3,
      query: "reading strategy",
      evidenceType: "Academic check-in",
      topic: "decimal addition",
      tags: ["reading", "independent"],
      from: "2026-03-08",
      to: "2026-03-09",
      fromOffsetMinutes: 300,
      toOffsetMinutes: 240,
    });
  });

  it("bounds search, topic, tags and pages and drops unsupported classifications", () => {
    const normalized = normalizeStudentTimelineInput({
      ...empty,
      page: 10_001,
      query: `  ${"q".repeat(240)}  `,
      topic: "t".repeat(1_200),
      evidenceType: "Unclear",
      tags: Array.from({ length: 15 }, (_, index) => `#Tag-${index}`),
    });

    expect(normalized.query).toHaveLength(200);
    expect(normalized.topic).toHaveLength(1_000);
    expect(normalized.tags).toHaveLength(MAX_STUDENT_TIMELINE_TAGS);
    expect(normalized.tags[0]).toBe("tag-0");
    expect(normalized.evidenceType).toBeUndefined();
    expect(normalized.page).toBe(1);
  });

  it("keeps a valid one-sided date when the other boundary is invalid", () => {
    expect(normalizeStudentTimelineFilters({
      ...empty,
      from: "2026-02-30",
      to: "2026-03-09",
      fromOffsetMinutes: 300,
      toOffsetMinutes: 0,
    })).toEqual({ ...empty, to: "2026-03-09", toOffsetMinutes: 0 });
  });

  it.each([undefined, null, "0", Infinity, 1.5, 841])(
    "drops dates with offset %s",
    (offset) => {
      expect(normalizeStudentTimelineFilters({
        ...empty,
        from: "2026-03-08",
        fromOffsetMinutes: offset as number | undefined,
      })).toEqual(empty);
    }
  );

  it("drops both boundaries of a reversed date range and ignores offsets without dates", () => {
    expect(normalizeStudentTimelineFilters({
      ...empty,
      from: "2026-03-10",
      to: "2026-03-09",
      fromOffsetMinutes: 240,
      toOffsetMinutes: 240,
    })).toEqual(empty);
    expect(normalizeStudentTimelineFilters({ ...empty, fromOffsetMinutes: 0 })).toEqual(empty);
    expect(normalizeStudentTimelineInput({ ...empty, page: "3" as unknown as number }).page).toBe(1);
  });

  it("keys normalized filters independent of tag order and includes the date offsets", () => {
    expect(studentTimelineFiltersKey({ query: " reading ", tags: ["#Support", "fluency"] }))
      .toBe(studentTimelineFiltersKey({ query: "reading", tags: ["fluency", "support"] }));
    expect(studentTimelineFiltersKey({ ...empty, from: "2026-03-08", fromOffsetMinutes: 300 }))
      .not.toBe(studentTimelineFiltersKey({ ...empty, from: "2026-03-08", fromOffsetMinutes: 240 }));
  });
});
