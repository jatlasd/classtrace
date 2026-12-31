import { describe, expect, it } from "vitest";
import { buildNoteDraft } from "@/lib/note-processing/build-note-draft";
import { draftToDisplay } from "@/lib/note-processing/draft-to-display";
import {
  formatFiling,
  parseFollowUpNotes,
  parseTags,
  reviewDraft,
} from "./capture-validation";

const roster = [
  {
    id: "jeremy",
    displayName: "Jeremy",
    mentionHandle: "jeremy",
    classGroupName: "Reading",
  },
  {
    id: "mary",
    displayName: "Mary",
    mentionHandle: "mary",
    classGroupName: "Reading",
  },
];

describe("draftToDisplay", () => {
  it("keeps parser needsReview for a resolved student", () => {
    const draft = buildNoteDraft(
      "@Jeremy still struggling on multiplying fractions review #fractions #review #checkin"
    );
    const display = draftToDisplay(draft, roster);

    expect(display.needsReview).toBe(true);
    expect(display.studentMentions).toEqual([
      {
        status: "resolved",
        student: expect.objectContaining({ id: "jeremy", displayName: "Jeremy" }),
      },
    ]);
  });

  it("marks unresolved mentions as needing review", () => {
    const draft = buildNoteDraft("@Unknown was confused #fractions");
    const display = draftToDisplay(draft, roster);

    expect(display.needsReview).toBe(true);
    expect(display.studentMentions).toEqual([
      { status: "unresolved", mention: "Unknown" },
    ]);
  });
});

describe("field parsers", () => {
  it("normalizes tags without hash prefix", () => {
    expect(parseTags("fractions, #review")).toEqual(["fractions", "review"]);
  });
});

describe("formatFiling", () => {
  it("joins the present details in filing order", () => {
    expect(
      formatFiling({
        students: ["Mary"],
        evidenceType: "Academic check-in",
        topic: "fractions",
        performance: undefined,
        behavior: ["careful", "persistent"],
        tags: ["Math"],
        followUpNotes: ["Not part of filing"],
      })
    ).toBe("Academic check-in · fractions · careful · persistent · #math");
  });
});

describe("reviewDraft", () => {
  const fields = {
    students: ["Mary"],
    evidenceType: "Academic check-in",
    tags: [],
    followUpNotes: [],
  };
  const ready = {
    studentResolved: true,
    photo: "none" as const,
    evidenceNote: "Mary explained the first step.",
    fields,
  };

  it("has nothing left to settle for a complete draft", () => {
    expect(reviewDraft(ready)).toMatchObject({
      blocker: null,
      preview: { attention: "", filing: "Academic check-in" },
    });
  });

  it.each([
    ["student", "Needs a student", { studentResolved: false, studentChanging: true }],
    ["student_change", "Changing student", { studentChanging: true, photo: "elsewhere" as const }],
    ["photo_loading", "Loading photo", { photo: "loading" as const }],
    ["photo", "Photo not here", { photo: "elsewhere" as const, evidenceNote: "" }],
    ["content", "Needs a note", { evidenceNote: "  ", dateValid: false }],
    [
      "evidence_type",
      "Needs a type",
      { fields: { ...fields, evidenceType: "Unclear" }, dateValid: false },
    ],
    ["date", "Needs a date", { dateValid: false }],
  ])("settles the %s before anything after it", (blocker, attention, changes) => {
    expect(reviewDraft({ ...ready, ...changes })).toMatchObject({
      blocker,
      preview: { attention },
    });
  });

  it("does not ask a photo without a note for a type", () => {
    expect(
      reviewDraft({
        ...ready,
        photo: "ready",
        evidenceNote: "",
        fields: { ...fields, evidenceType: "" },
      })
    ).toMatchObject({
      blocker: null,
      photoOnly: true,
      preview: { filing: "Photo evidence" },
    });
  });
});

describe("Evidence note prefill", () => {
  it("keeps safe tag wording in the note and the tag in structured metadata", () => {
    const display = draftToDisplay(
      buildNoteDraft("@Mary worked on #reading"),
      roster
    );

    expect(display.cleanText).toBe("worked on reading");
    expect(display.tags).toEqual(["reading"]);
  });
});

describe("parseFollowUpNotes", () => {
  it("keeps a comma inside the teacher's sentence", () => {
    expect(
      parseFollowUpNotes("Check in Monday, then regroup\n\nSend home the probe")
    ).toEqual(["Check in Monday, then regroup", "Send home the probe"]);
  });
});
