import { describe, expect, it } from "vitest";
import type { CaptureRosterStudent } from "./resolve-capture-students";
import { addStudent, listMentions, replaceStudent, shareNote } from "./share-note";

const roster: CaptureRosterStudent[] = ["Mary", "Jeff", "Nina"].map((name) => ({
  id: `student_${name.toLowerCase()}`,
  displayName: name,
  mentionHandle: name.toLowerCase(),
  classGroupName: "Period 2",
}));

const notesFrom = (rawNote: string) =>
  shareNote(rawNote, roster).map((note) => note.rawNote);

describe("shareNote", () => {
  it("gives every student named the same words, with only their own name", () => {
    const notes = shareNote("@Mary @Jeff @Nina needed number lines #integers", roster);
    expect(notes).toEqual(
      roster.map((student) => ({
        rawNote: `@${student.displayName} needed number lines #integers`,
        students: { status: "resolved_one_student", student },
      }))
    );
  });

  it.each([
    "@Mary @Jeff needed number lines",
    "@Mary, @Jeff needed number lines",
    "@Mary and @Jeff needed number lines",
    "@Mary AND @Jeff needed number lines",
    "@Mary & @Jeff needed number lines",
    "@Mary/@Jeff needed number lines",
    "@Mary\n@Jeff needed number lines",
    "@Mary@Jeff needed number lines",
    "@Mary, @Jeff, and @mary needed number lines",
  ])("reads names side by side: %j", (rawNote) => {
    expect(notesFrom(rawNote)).toEqual([
      "@Mary needed number lines",
      "@Jeff needed number lines",
    ]);
  });

  it("leaves everything else as typed, wherever the names are", () => {
    expect(notesFrom("  Used $1 tiles,\nwith @Mary and @Jeff.\n\nand then #math ")).toEqual([
      "  Used $1 tiles,\nwith @Mary.\n\nand then #math ",
      "  Used $1 tiles,\nwith @Jeff.\n\nand then #math ",
    ]);
  });

  it.each([
    "@Mary helped @Jeff with fractions",
    "@Mary needed number lines @Jeff",
    "@Mary @Jeff needed number lines\n@Nina worked alone",
    "@Mary read, @Jeff listened",
    "@Mary, then @Jeff",
    "@Mary andy @Jeff",
  ])("gives nobody a note when the names are apart: %j", (rawNote) => {
    expect(notesFrom(rawNote)).toEqual([]);
  });

  it("keeps a name that is not on the roster, to resolve in review", () => {
    expect(shareNote("@Mary @Tessa read", roster)[1]).toEqual({
      rawNote: "@Tessa read",
      students: { status: "unresolved_student", unresolvedMentions: ["Tessa"] },
    });
  });

  it("answers at once on the longest note a teacher can write", () => {
    const startedAt = performance.now();
    shareNote(`@Mary ${" and, ".repeat(1_600)}x`, roster);
    shareNote("@a ".repeat(3_300), roster);
    expect(performance.now() - startedAt).toBeLessThan(500);
  });
});

it("lists each student named once, as first typed", () => {
  expect(listMentions("@Mary @jeff @mary @Jeff")).toEqual(["Mary", "jeff"]);
  expect(listMentions("nobody yet @")).toEqual([]);
});

describe("addStudent", () => {
  const text = (markup: string, handle = "nina") => addStudent(markup, handle).text;

  it("puts the first student at the start", () => {
    expect(addStudent("", "mary")).toEqual({
      markup: "@[mary](mary) ",
      text: "@mary ",
    });
    expect(text("read a page", "mary")).toBe("@mary read a page");
  });

  it("puts another student with the names, not after the words", () => {
    expect(text("@[mary](mary) ")).toBe("@mary @nina ");
    expect(text("@[mary](mary) read #[math](math) ")).toBe("@mary @nina read #math ");
    expect(text("@Mary, @[jeff](jeff): read")).toBe("@Mary, @jeff @nina: read");
    expect(text("Worked with @Mary")).toBe("Worked with @Mary @nina ");
  });

  it("never runs a name into the next word", () => {
    expect(text("@[mary](mary)s book")).toBe("@mary @nina s book");
  });

  it("makes a note every student named can share", () => {
    const { text: note } = addStudent("@[mary](mary) read a page", "jeff");
    expect(notesFrom(note)).toEqual(["@mary read a page", "@jeff read a page"]);
  });
});

describe("replaceStudent", () => {
  it("changes every use of the typed name and nothing else", () => {
    expect(replaceStudent("@Marry read, then @marry rested #[marry](marry)", "Marry", "mary")).toEqual({
      markup: "@[mary](mary) read, then @[mary](mary) rested #[marry](marry)",
      text: "@mary read, then @mary rested #marry",
    });
  });

  it("leaves a longer name that starts the same way", () => {
    expect(replaceStudent("@Mar and @Marta read", "Mar", "mary").text).toBe(
      "@mary and @Marta read"
    );
  });
});
