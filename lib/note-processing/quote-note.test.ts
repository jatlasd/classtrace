import { describe, expect, it } from "vitest";
import { buildNoteDraft } from "./build-note-draft";
import { draftToDisplay, type FilingReasons } from "./draft-to-display";
import { quoteTeacherWords, splitNoteWords } from "./quote-note";

function reasonFor(note: string, field: keyof FilingReasons) {
  return draftToDisplay(buildNoteDraft(note), []).reasons[field];
}

function quoted(note: string, field: keyof FilingReasons): string[] {
  return (reasonFor(note, field)?.sources ?? []).map((source) => source.text);
}

describe("filing reasons", () => {
  it("quotes the teacher's own wording instead of the matched phrase", () => {
    expect(quoted("@Mary Struggled with fractions", "performance")).toEqual([
      "Struggled",
    ]);
    expect(
      quoteTeacherWords(splitNoteWords("Then put his head down, twice"), [
        "put",
        "head",
        "down",
      ])
    ).toEqual({ kind: "words", text: "put his head down" });
  });

  it("includes the negation that changed a phrase's meaning", () => {
    expect(
      quoted("@Owen didn’t need help on the exit ticket", "performance")
    ).toEqual(["didn’t need help"]);
  });

  it("quotes shorthand that only expands across several words", () => {
    expect(
      quoted("@Eli compared fractions in sm grp today", "performance")
    ).toEqual(["sm grp"]);
  });

  it("names the hashtag as the teacher typed it", () => {
    expect(quoted("@Tessa had a rough start #Behavior", "evidenceType")).toEqual(
      ["#Behavior"]
    );
  });

  it("states a score the way it was read, including inverted counts", () => {
    expect(quoted("@Nina got 9/10 on the fractions quiz", "performance")).toEqual(
      ["9 of 10 correct"]
    );
    expect(quoted("@Nina missed 2/10 spelling words", "evidenceType")).toContain(
      "8 of 10 correct"
    );
    expect(quoted("@Caleb went from 48 to 62 wpm", "performance")).toEqual([
      "48 to 62",
    ]);
  });

  it("has no source when nothing specific was recognized", () => {
    expect(reasonFor("@Caleb seemed tired", "evidenceType")).toEqual({
      sources: [],
      tentative: true,
    });
    expect(reasonFor("@Caleb seemed tired", "performance")).toBeUndefined();
  });

  it("marks an inferred performance as tentative but not a subject check-in", () => {
    const note = "@Jeremy compared fractions using fraction bars";

    expect(reasonFor(note, "performance")?.tentative).toBe(true);
    expect(reasonFor(note, "evidenceType")).toMatchObject({ tentative: false });
    expect(reasonFor("@Mary struggled with fractions", "performance")).toMatchObject(
      { tentative: false }
    );
  });
});
