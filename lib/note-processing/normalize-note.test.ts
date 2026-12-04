import { describe, expect, it } from "vitest";
import { normalizeNoteText, normalizeTagText } from "./normalize-note";

describe("normalizeNoteText", () => {
  it("makes phone-keyboard punctuation comparable", () => {
    expect(normalizeNoteText("Wouldn’t start — then “tried”")).toBe(
      "would not start . then \"tried\""
    );
  });

  it("expands contractions into plain negation", () => {
    expect(normalizeNoteText("didn't, can't, won't, cannot, isn't")).toBe(
      "did not, can not, will not, can not, is not"
    );
  });

  it("expands common teacher shorthand", () => {
    expect(
      normalizeNoteText("w/ prompts, w/o calculator b/c hw sm grp 1:1 redirs mtg 5min")
    ).toBe(
      "with prompts, without calculator because homework small group one on one redirections meeting 5 minutes"
    );
  });

  it("splits word hyphens but keeps number ranges", () => {
    expect(normalizeNoteText("off-task for 3-4 minutes")).toBe(
      "off task for 3-4 minutes"
    );
  });

  it("leaves ambiguous shorthand alone", () => {
    expect(normalizeNoteText("sg ot bc")).toBe("sg ot bc");
  });
});

describe("normalizeTagText", () => {
  it("splits camelCase and underscores in tags", () => {
    expect(normalizeTagText("readingFluency")).toBe("reading fluency");
    expect(normalizeTagText("exit_ticket")).toBe("exit ticket");
  });
});
