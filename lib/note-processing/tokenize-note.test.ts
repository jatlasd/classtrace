import { describe, expect, it } from "vitest";
import { lightStem, tokenizeSegments } from "./tokenize-note";

describe("lightStem", () => {
  it.each([
    ["struggled", "struggling"],
    ["struggles", "struggling"],
    ["refuses", "refused"],
    ["reminders", "reminder"],
    ["studies", "studied"],
    ["running", "runs"],
    ["independently", "independent"],
    ["sentences", "sentence"],
    ["forgot", "forget"],
    ["needed", "need"],
  ])("merges %s with %s", (left, right) => {
    expect(lightStem(left)).toBe(lightStem(right));
  });

  it.each([
    ["ran", "run"],
    ["got", "get"],
    ["off", "of"],
    ["focus", "foci"],
    ["family", "fami"],
    ["here", "her"],
  ])("keeps %s apart from %s", (left, right) => {
    expect(lightStem(left)).not.toBe(lightStem(right));
  });
});

describe("tokenizeSegments", () => {
  it("splits clauses on punctuation and contrast words", () => {
    const segments = tokenizeSegments("not loud at first, but loud later then quiet");

    expect(segments.map((segment) => segment.tokens.map((t) => t.text))).toEqual([
      ["not", "loud", "at", "first"],
      ["loud", "later"],
      ["quiet"],
    ]);
  });

  it("reads digits, decimals, and number words as values", () => {
    const [segment] = tokenizeSegments("three reminders 2.5 minutes 8/10");

    expect(segment.tokens.map((token) => token.value)).toEqual([
      3,
      undefined,
      2.5,
      undefined,
      8,
      undefined,
      10,
    ]);
  });
});
