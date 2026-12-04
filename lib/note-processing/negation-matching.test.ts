import { describe, expect, it } from "vitest";
import { analyzeNote } from "./analyze-note";
import { matchBehavior } from "./match-behavior";
import { matchPerformance } from "./match-performance";
import { parseRawNote } from "./parse-raw-note";

function analyze(rawNote: string) {
  return analyzeNote(parseRawNote(rawNote));
}

describe("negated phrase matching", () => {
  it("keeps ordinary positive phrase matches", () => {
    expect(
      matchBehavior(analyze("@Mary was disruptive during class")).map(
        (result) => result.value
      )
    ).toContain("disruption");
    expect(
      matchPerformance(analyze("@Mary is struggling with fractions")).value
    ).toBe("struggling");
  });

  it("suppresses ordinary negated behavior and performance phrases", () => {
    expect(
      matchBehavior(analyze("@Mary was not disruptive during class")).map(
        (result) => result.value
      )
    ).not.toContain("disruption");
    expect(
      matchPerformance(
        analyze("@Mary is not struggling with fractions")
      ).value
    ).toBe("unclear");
  });

  it("reads 'no longer struggling' as change rather than plain negation", () => {
    expect(
      matchPerformance(
        analyze("@Mary is no longer struggling with fractions")
      ).value
    ).toBe("improving");
  });

  it("does not let an earlier negation hide a later positive clause", () => {
    expect(
      matchBehavior(
        analyze(
          "@Mary was not disruptive at first, but became disruptive later"
        )
      ).map((result) => result.value)
    ).toContain("disruption");
  });

  it("does not mistake the ambiguous 'not only' construction for negation", () => {
    expect(
      matchBehavior(
        analyze("@Mary was not only disruptive but also loud")
      ).map((result) => result.value)
    ).toContain("disruption");
  });
});
