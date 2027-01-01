import { describe, expect, it } from "vitest";
import {
  evidenceWordWhere,
  searchWords,
} from "@/lib/evidence/evidence-text-search";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

describe("searchWords", () => {
  it("splits a search into the separate words to find", () => {
    expect(searchWords("  decimal,  “place value”  decimal ")).toEqual([
      "decimal",
      "place",
      "value",
    ]);
    expect(searchWords("@mary #reading")).toEqual(["@mary", "#reading"]);
  });

  it("has nothing to find in blank text or a bare symbol", () => {
    expect(searchWords("   ")).toEqual([]);
    expect(searchWords("@ # ?")).toEqual([]);
  });

  it("bounds the length of the text and the number of words", () => {
    expect(searchWords("r".repeat(INPUT_LIMITS.evidenceSearch + 50))).toEqual([
      "r".repeat(INPUT_LIMITS.evidenceSearch),
    ]);
    expect(
      searchWords(Array.from({ length: 20 }, (_, index) => `w${index}`).join(" "))
    ).toHaveLength(8);
  });
});

describe("evidenceWordWhere", () => {
  it("looks in everything a teacher can see, with students kept to the workspace", () => {
    const contains = { contains: "Reading", mode: "insensitive" };
    expect(evidenceWordWhere("workspace_1", "Reading")).toEqual({
      OR: [
        { evidenceNote: contains },
        { summary: contains },
        {
          rosterStudent: {
            workspaceId: "workspace_1",
            archivedAt: null,
            OR: [{ displayName: contains }, { mentionHandle: contains }],
          },
        },
        { classGroup: { name: contains } },
        { evidenceType: contains },
        { topic: contains },
        { performance: contains },
        { behavior: contains },
        { followUpNotes: contains },
        { tags: { has: "reading" } },
      ],
    });
  });

  it("limits an @ to student handles in the workspace", () => {
    expect(evidenceWordWhere("workspace_1", "@MaRy")).toEqual({
      rosterStudent: {
        workspaceId: "workspace_1",
        archivedAt: null,
        mentionHandle: { contains: "MaRy", mode: "insensitive" },
      },
    });
  });

  it("limits a # to the tag, or the tag as it was written in the note", () => {
    expect(evidenceWordWhere("workspace_1", "#Reading")).toEqual({
      OR: [
        { tags: { has: "reading" } },
        { evidenceNote: { contains: "#Reading", mode: "insensitive" } },
      ],
    });
  });
});
