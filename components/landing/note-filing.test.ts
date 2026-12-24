import { describe, expect, it } from "vitest";
import { fileNote, findSourceWords } from "./note-filing";

function filed(note: string) {
  return fileNote(note).found.map(({ words, filed }) => [
    words,
    ...filed.map(({ field, value }) => `${field}: ${value}`),
  ]);
}

describe("landing note filing", () => {
  it("traces each result to the teacher's own words", () => {
    const result = fileNote(
      "@nina started the decimal problems on her own before I reached her desk",
    );
    expect(result.student).toMatchObject({
      status: "resolved_one_student",
      student: { displayName: "Nina" },
    });
    expect(result.evidenceType).toBe("Academic check-in");
    expect(result.found).toEqual([
      {
        words: "decimal",
        filed: [
          { field: "Topic", value: "decimals" },
          { field: "Evidence type", value: "Academic check-in" },
        ],
      },
      { words: "on her own", filed: [{ field: "Performance", value: "independent" }] },
    ]);
    expect(result.evidenceNote).not.toContain("@");
  });

  it("files a tag as the teacher typed it", () => {
    expect(filed("@nina needed help to start subtraction #getting-started")).toContainEqual(
      expect.arrayContaining(["#getting-started", "Your tag: #getting-started"]),
    );
  });

  it("finds nothing it has no words for", () => {
    const result = fileNote("@owen quiet today");
    expect(result.found).toEqual([]);
    expect(result.evidenceType).toBe("General observation");
  });

  it("does not claim a negated or partial match", () => {
    expect(filed("@nina did not work on her own").flat()).not.toContain(
      "Performance: independent",
    );
    expect(findSourceWords("@nina looked at the fractional chart", "phrase:action")).toBeNull();
    expect(findSourceWords("@nina #decimals", "phrase:decimals")).toBeNull();
  });

  it("keeps a note without exactly one student from resolving", () => {
    expect(fileNote("started right away").student.status).toBe("no_student_mentioned");
    expect(fileNote("@nina and @mary shared a table").student.status).toBe(
      "multiple_students",
    );
    expect(fileNote("@nobody started right away").student.status).toBe(
      "unresolved_student",
    );
  });
});
