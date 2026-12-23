import { describe, expect, it } from "vitest";
import { buildNoteDraft } from "@/lib/note-processing/build-note-draft";
import { draftToDisplay } from "@/lib/note-processing/draft-to-display";
import {
  formatFiling,
  parseTags,
  validateSingleStudentForInterpretation,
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
        tags: ["math"],
        followUpNotes: ["Not part of filing"],
      })
    ).toBe("Academic check-in · fractions · careful · persistent · #math");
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

describe("validateSingleStudentForInterpretation", () => {
  it("allows exactly one resolved student", () => {
    const display = draftToDisplay(
      buildNoteDraft("@Mary worked through the reading passage #reading"),
      roster
    );

    expect(validateSingleStudentForInterpretation(display)).toEqual({
      status: "valid_one_student",
      student: roster[1],
    });
  });

  it("allows repeated mentions of the same resolved roster student", () => {
    const repeatedMentionRoster = [
      {
        id: "student_mary",
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupName: "Reading",
      },
    ];
    const display = draftToDisplay(
      buildNoteDraft("@Mary checked her work after @Mary used a strategy #reading"),
      repeatedMentionRoster
    );

    expect(display.studentMentions).toHaveLength(1);
    expect(validateSingleStudentForInterpretation(display)).toEqual({
      status: "valid_one_student",
      student: repeatedMentionRoster[0],
    });
  });

  it("blocks review validation with no student", () => {
    const display = draftToDisplay(
      buildNoteDraft("Worked through the reading passage #reading"),
      roster
    );

    expect(validateSingleStudentForInterpretation(display)).toEqual({
      status: "no_student",
    });
  });

  it("blocks review validation with unresolved students", () => {
    const display = draftToDisplay(
      buildNoteDraft("@Unknown worked through the reading passage #reading"),
      roster
    );

    expect(validateSingleStudentForInterpretation(display)).toEqual({
      status: "unresolved_student",
      studentNames: ["Unknown"],
    });
  });

  it("blocks review validation with multiple students", () => {
    const display = draftToDisplay(
      buildNoteDraft("@Mary and @Jeremy worked through the passage #reading"),
      roster
    );

    expect(validateSingleStudentForInterpretation(display)).toEqual({
      status: "multiple_students",
      studentNames: ["Mary", "Jeremy"],
    });
  });
});
