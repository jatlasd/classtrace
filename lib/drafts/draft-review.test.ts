import { describe, expect, it } from "vitest";
import {
  createDraftContent,
  type DraftContent,
} from "@/lib/drafts/draft-content";
import {
  correctFiling,
  describeConflicts,
  describeDraft,
  offerReread,
  resolveDraftStudent,
  toReviewedEvidence,
} from "@/lib/drafts/draft-review";

const roster = ["Mary", "Jeff"].map((displayName) => ({
  id: `student_${displayName.toLowerCase()}`,
  displayName,
  mentionHandle: displayName.toLowerCase(),
  classGroupName: "Period 3",
}));

const context = {
  roster,
  photo: "none" as const,
  earliestDate: "2026-12-01",
  today: "2026-12-26",
};

function capture(rawNote: string, changes: Partial<DraftContent> = {}) {
  return {
    ...createDraftContent({
      rawNote,
      capturedAt: new Date(2026, 11, 26, 9).getTime(),
      rosterStudentId: null,
      photoId: null,
    }),
    ...changes,
  };
}

const fractions = "@Mary solved fractions after a reminder #math";

describe("a draft's student", () => {
  it("comes from the one roster student the note names", () => {
    expect(resolveDraftStudent(capture(fractions), roster)).toEqual({
      status: "resolved",
      student: roster[0],
    });
  });

  it("is the teacher's choice once made, whatever the note says", () => {
    const chosen = capture(fractions, { rosterStudentId: "student_jeff" });
    expect(resolveDraftStudent(chosen, roster)).toMatchObject({
      student: roster[1],
    });
  });

  it("never falls back to the note when the chosen student has left", () => {
    const chosen = capture(fractions, { rosterStudentId: "student_jeff" });
    const left = resolveDraftStudent(chosen, [roster[0]]);
    expect(left).toEqual({ status: "unavailable" });
    expect(describeDraft(chosen, { ...context, roster: [roster[0]] }).blocker).toBe(
      "student"
    );
  });

  it("stays unsettled for no student, an unknown one, or several", () => {
    expect(resolveDraftStudent(capture("Solved it"), roster).status).toBe("missing");
    expect(resolveDraftStudent(capture("@Owen solved it"), roster)).toEqual({
      status: "unmatched",
      mention: "Owen",
    });
    expect(
      resolveDraftStudent(capture("@Mary helped @Jeff"), roster).status
    ).toBe("missing");
  });
});

describe("a draft's filing", () => {
  it("is what ClassTrace read, with the teacher's corrections on top", () => {
    const draft = capture(fractions);
    const corrected = {
      ...draft,
      ...correctFiling(draft, "topic", "adding fractions"),
    };
    expect(describeDraft(corrected, context)).toMatchObject({
      blocker: null,
      values: { topic: "adding fractions", tags: "#math" },
      readValues: { topic: "fractions" },
    });
    expect(correctFiling(corrected, "topic", "fractions")).toEqual({
      corrections: {},
    });
  });

  it("keeps a value the teacher removed", () => {
    const draft = capture(fractions);
    const removed = { ...draft, ...correctFiling(draft, "tags", "") };
    expect(describeDraft(removed, context).fields.tags).toEqual([]);
  });

  it("does not follow an edited note until the teacher asks", () => {
    const edited = capture(fractions, {
      evidenceNote: "Read a passage aloud.",
    });
    expect(describeDraft(edited, context).values.topic).toBe("fractions");

    const offer = offerReread(edited);
    expect(offer?.source).toEqual({
      note: "Read a passage aloud.",
      tags: "#math",
    });
    const reread = { ...edited, reading: offer!.source };
    expect(describeDraft(reread, context).values.topic).not.toBe("fractions");
    expect(describeDraft(reread, context).values.tags).toContain("#math");
    expect(offerReread(reread)).toBeNull();
  });

  it("offers nothing for a note that was not changed", () => {
    expect(offerReread(capture(fractions))).toBeNull();
    expect(offerReread(capture(fractions, { evidenceNote: "  " }))).toBeNull();
  });

  it("drops suggestions once the wording behind them changes", () => {
    const draft = capture("@Mary was confused by fractions");
    expect(describeDraft(draft, context).suggestedFollowUps).not.toEqual([]);
    expect(
      describeDraft({ ...draft, evidenceNote: "Solved it." }, context)
        .suggestedFollowUps
    ).toEqual([]);
  });
});

describe("approval", () => {
  it("accepts only a date from the workspace's first day to today", () => {
    const blockerOn = (evidenceDate: string) =>
      describeDraft(capture(fractions, { evidenceDate }), context).blocker;
    expect(blockerOn("2026-12-01")).toBeNull();
    expect(blockerOn("2026-11-30")).toBe("date");
    expect(blockerOn("2026-12-27")).toBe("date");
    expect(blockerOn("")).toBe("date");
  });

  it("waits for a photo that is loading or on another device", () => {
    const draft = capture(fractions, { photoId: "photo_1" });
    const blockerFor = (photo: "loading" | "elsewhere" | "ready") =>
      describeDraft(draft, { ...context, photo }).blocker;
    expect(blockerFor("loading")).toBe("photo_loading");
    expect(blockerFor("elsewhere")).toBe("photo");
    expect(blockerFor("ready")).toBeNull();
  });

  it("submits what is shown, without the original capture", () => {
    const draft = capture(fractions, {
      rosterStudentId: "student_jeff",
      evidenceNote: "  Solved three problems.  ",
      evidenceDate: "2026-12-22",
      corrections: { behavior: "persistent, focused", followUpNotes: "" },
    });
    const evidence = toReviewedEvidence(
      draft,
      describeDraft(draft, context),
      300
    );
    expect(evidence).toMatchObject({
      rosterStudentId: "student_jeff",
      evidenceDate: "2026-12-22",
      evidenceDateOffsetMinutes: 300,
      evidenceNote: "Solved three problems.",
      topic: "fractions",
      behavior: ["persistent", "focused"],
      tags: ["math"],
      followUpNotes: [],
    });
    expect(evidence?.summary).toContain("Jeff");
    expect(JSON.stringify(evidence)).not.toMatch(/@Mary|reminder #math/);
  });

  it("submits a photo without inventing a summary or type", () => {
    const draft = capture("", {
      rosterStudentId: "student_mary",
      photoId: "photo_1",
    });
    const review = describeDraft(draft, { ...context, photo: "ready" });
    expect(review).toMatchObject({ blocker: null, photoOnly: true });
    expect(toReviewedEvidence(draft, review, 0)).toMatchObject({
      evidenceNote: undefined,
      summary: undefined,
      evidenceType: undefined,
    });
  });

  it("submits nothing without a student", () => {
    const draft = capture("Solved it");
    expect(toReviewedEvidence(draft, describeDraft(draft, context), 0)).toBeNull();
  });
});

describe("describeConflicts", () => {
  it("shows both sides in the teacher's words", () => {
    const mine = capture(fractions, {
      rosterStudentId: "student_jeff",
      evidenceNote: " ",
      photoId: "photo_1",
      corrections: { topic: "" },
    });
    const theirs = capture(fractions, {
      rosterStudentId: "student_gone",
      evidenceNote: "Theirs.",
      evidenceDate: "",
    });

    expect(
      describeConflicts(
        mine,
        theirs,
        ["rosterStudentId", "evidenceNote", "evidenceDate", "photoId", "topic"],
        roster
      ).map(({ label, mine, theirs }) => [label, mine, theirs])
    ).toEqual([
      ["Student", "Jeff", "A student not on your active roster"],
      ["Evidence note", "No note", "Theirs."],
      ["Date", "December 26, 2026", "No date"],
      ["Photo", "Photo attached", "No photo"],
      ["Topic", "None", "fractions"],
    ]);
  });
});
