import { describe, expect, it } from "vitest";
import {
  createDraftContent,
  type DraftContent,
} from "@/lib/drafts/draft-content";
import { acceptTheirs, mergeDrafts, sameField } from "@/lib/drafts/merge-draft";

const base: DraftContent = {
  ...createDraftContent({
    rawNote: "@Mary solved two problems #math",
    capturedAt: Date.UTC(2026, 11, 26, 15),
    rosterStudentId: "student_mary",
    photoId: "photo_1",
  }),
  corrections: { topic: "fractions" },
};

function changed(changes: Partial<DraftContent>): DraftContent {
  return { ...base, ...changes };
}

describe("mergeDrafts", () => {
  it("combines changes to different parts of a draft", () => {
    const mine = changed({
      evidenceNote: "Solved two.",
      corrections: { topic: "fractions", behavior: "persistent" },
    });
    const theirs = changed({
      rosterStudentId: "student_jeff",
      evidenceDate: "2026-12-24",
      photoId: null,
      corrections: { topic: "decimals" },
    });

    expect(mergeDrafts(base, mine, theirs)).toEqual({
      conflicts: [],
      content: changed({
        rosterStudentId: "student_jeff",
        evidenceNote: "Solved two.",
        evidenceDate: "2026-12-24",
        photoId: null,
        corrections: { topic: "decimals", behavior: "persistent" },
      }),
    });
  });

  it("gives the same result whichever device merges", () => {
    const mine = changed({ evidenceNote: "Solved two." });
    const theirs = changed({ rosterStudentId: "student_jeff" });
    expect(mergeDrafts(base, mine, theirs)).toEqual(
      mergeDrafts(base, theirs, mine)
    );
  });

  it("never picks a side when both changed the same thing", () => {
    const mine = changed({
      rosterStudentId: "student_jeff",
      evidenceNote: "Mine.",
      corrections: {},
    });
    const theirs = changed({
      rosterStudentId: "student_nina",
      evidenceNote: "Theirs.",
      corrections: { topic: "decimals" },
    });

    const { content, conflicts } = mergeDrafts(base, mine, theirs);
    expect(conflicts).toEqual(["rosterStudentId", "evidenceNote", "topic"]);
    expect(content).toEqual(mine);
  });

  it("does not ask about a change both devices agree on", () => {
    const same = changed({ evidenceNote: "Solved two.", corrections: {} });
    expect(mergeDrafts(base, same, { ...same })).toEqual({
      content: same,
      conflicts: [],
    });
  });

  it("keeps a new reading with the note it was made from", () => {
    const reading = { note: "Read aloud.", tags: "#math" };
    const theirs = changed({ evidenceNote: "Read aloud.", reading });

    expect(mergeDrafts(base, base, theirs).content.reading).toEqual(reading);
    expect(
      mergeDrafts(base, changed({ evidenceNote: "Mine." }), theirs).content
    ).toMatchObject({ evidenceNote: "Mine.", reading: null });
  });
});

describe("settling a conflict", () => {
  it("takes only the disputed values from the other device", () => {
    const mine = changed({
      evidenceNote: "Mine.",
      corrections: { topic: "decimals", behavior: "persistent" },
    });
    const reading = { note: "Theirs.", tags: "" };
    const theirs = changed({
      evidenceNote: "Theirs.",
      reading,
      corrections: {},
    });

    expect(acceptTheirs(mine, theirs, ["evidenceNote", "topic"])).toEqual(
      changed({
        evidenceNote: "Theirs.",
        reading,
        corrections: { behavior: "persistent" },
      })
    );
    expect(mine.corrections.topic).toBe("decimals");
  });

  it("compares one value at a time", () => {
    const other = changed({ photoId: null, corrections: { topic: "decimals" } });
    expect(sameField(base, other, "photoId")).toBe(false);
    expect(sameField(base, other, "topic")).toBe(false);
    expect(sameField(base, other, "evidenceNote")).toBe(true);
  });
});
