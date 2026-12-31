import { describe, expect, it } from "vitest";
import type { CaptureRosterStudent } from "./resolve-capture-students";
import {
  addStudent,
  giveLineTo,
  giveLineToEveryone,
  readComposerText,
  splitCapture,
  startLinesAtNames,
} from "./split-capture";

const roster: CaptureRosterStudent[] = [
  "Mary",
  "Jeff",
  "Nina",
  "Caleb",
  "Owen",
].map((name) => ({
  id: `student_${name.toLowerCase()}`,
  displayName: name,
  mentionHandle: name.toLowerCase(),
  classGroupName: "Period 2",
}));

/** What each student receives, or the question that has to be answered first. */
function split(note: string) {
  const { shares, question } = splitCapture(note, roster);
  return (
    question ??
    Object.fromEntries(shares.map(({ handle, rawNote }) => [handle, rawNote]))
  );
}

describe("splitCapture", () => {
  it("gives each student only what was written about them", () => {
    const note = [
      "@Mary @Jeff @Nina needed number lines",
      "@Caleb completed independently",
      "@Owen needed repeated redirection",
      "#integers",
    ].join("\n");

    expect(split(note)).toEqual({
      mary: "@Mary needed number lines\n#integers",
      jeff: "@Jeff needed number lines\n#integers",
      nina: "@Nina needed number lines\n#integers",
      caleb: "@Caleb completed independently\n#integers",
      owen: "@Owen needed repeated redirection\n#integers",
    });
    expect(splitCapture(note, roster).shares.map(({ student }) => student)).toEqual(
      roster
    );
  });

  it("gives lines above the first name to everyone, in the order written", () => {
    expect(
      split("Small group on fractions\n\n@Mary @Jeff used tiles\n@Jeff explained it")
    ).toEqual({
      mary: "@Mary Small group on fractions\nused tiles",
      jeff: "@Jeff Small group on fractions\nused tiles\nexplained it",
    });
  });

  it.each([
    "@Mary, @Jeff & @Nina: read aloud",
    "@Mary @Jeff and @Nina read aloud",
    "@Mary/@Jeff + @Nina, read aloud",
    "  - @Mary @Jeff @Nina read aloud",
    "1. @Mary @Jeff @Nina read aloud",
    "@Mary @Jeff @Nina\tread aloud  ",
  ])("reads the names that start %j", (note) => {
    expect(split(note)).toEqual({
      mary: "@Mary read aloud",
      jeff: "@Jeff read aloud",
      nina: "@Nina read aloud",
    });
  });

  it("keeps tags with the line they are on, and those above or below all names for everyone", () => {
    expect(split("#math #warmup\n@Mary added #facts\n@Jeff drew it\n\n#math, #exit")).toEqual({
      mary: "@Mary #math #warmup\nadded #facts\n#math, #exit",
      jeff: "@Jeff #math #warmup\ndrew it\n#math, #exit",
    });
  });

  it("names a student once however often and however they are typed", () => {
    expect(split("@Mary began\n@JEFF helped set up\n@mary finished as @MARY said")).toEqual({
      mary: "@Mary began\nfinished as @MARY said",
      jeff: "@JEFF helped set up",
    });
  });

  it("keeps a name that is not on the roster, and one with nothing written", () => {
    const { shares, question } = splitCapture("@Tessa read aloud\n@Mary", roster);
    expect(question).toBeNull();
    expect(shares).toEqual([
      { name: "Tessa", handle: "tessa", student: null, rawNote: "@Tessa read aloud" },
      { name: "Mary", handle: "mary", student: roster[0], rawNote: "@Mary" },
    ]);
  });

  it.each([
    "",
    "  read aloud\n\n#reading ",
    " @Mary read aloud\nthen stopped  ",
    "worked with @Mary\n@mary finished",
    "@Stacy read\n@",
  ])("leaves %j as typed, because one student or none is named", (note) => {
    const { shares, question } = splitCapture(note, roster);
    expect(question).toBeNull();
    expect(shares.map(({ rawNote }) => rawNote)).toEqual(
      note.includes("@") ? [note.trim()] : []
    );
  });

  it.each([
    ["@Mary helped @Jeff", 0, "jeff", false, ""],
    ["Paired @Mary with @Jeff", 0, "mary", false, "Paired"],
    ["@Nina led\nPaired @Mary with @Jeff", 1, "mary", false, ""],
    ["Called home about @Mary\n@Jeff read", 0, "mary", true, "Called home about"],
    ["@Mary read\nworked beside @Jeff", 1, "jeff", true, ""],
    // Jeff's note would name Mary, so this is not only a repeat.
    ["@Mary @Jeff read what @Mary wrote", 0, "mary", false, ""],
  ])(
    "asks about the name inside a line of %j",
    (note, line, handle, isOnlyName, forEveryone) => {
      expect(split(note)).toEqual({
        kind: "name_inside",
        line,
        handle,
        isOnlyName,
        forEveryone,
      });
    }
  );

  it("asks whose tags are on a line between two students", () => {
    expect(split("@Mary solved it\n#math\n@Jeff refused\n#behavior")).toEqual({
      kind: "whose_line",
      line: 1,
      text: "#math",
      above: ["mary"],
    });
  });

  it("asks who an unnamed line below a name is for", () => {
    expect(split("@Mary @Jeff used tiles\nthen stopped\n@Nina read")).toEqual({
      kind: "whose_line",
      line: 1,
      text: "then stopped",
      above: ["mary", "jeff"],
    });
  });

  it("does not ask when the names above are already everyone", () => {
    expect(split("@Mary @Jeff used tiles\nthen stopped")).toEqual({
      mary: "@Mary used tiles\nthen stopped",
      jeff: "@Jeff used tiles\nthen stopped",
    });
  });

  it("asks for the name after an unfinished @", () => {
    expect(split("@Mary read\n@Jeff wrote\n@ ")).toEqual({ kind: "unfinished_name" });
  });

  it("stops at ten students", () => {
    const names = Array.from({ length: 11 }, (_, index) => `@s${index}`);
    expect(split(`${names.slice(0, 10).join(" ")} lined up`)).toHaveProperty("s9");
    expect(split(`${names.join(" ")} lined up`)).toEqual({
      kind: "too_many",
      count: 11,
    });
  });

  it("answers at once for a long line that is almost only tags", () => {
    const note = `@Mary read\n@Jeff wrote\n${"#tag ".repeat(1_500)}word`;
    const startedAt = performance.now();
    expect(split(note)).toMatchObject({ kind: "whose_line", line: 2 });
    expect(performance.now() - startedAt).toBeLessThan(500);
  });
});

describe("answering in the note itself", () => {
  const chosen = (note: string) => note.replace(/@(\w+)/g, "@[$1]($1)");

  it.each([
    ["@mary read, @jeff wrote; @nina & @owen listened", "@mary read\n@jeff wrote\n@nina & @owen listened"],
    ["Paired @mary with @jeff", "Paired\n@mary with\n@jeff"],
    ["@mary @jeff read what @mary wrote", "@mary @jeff read what\n@mary wrote"],
  ])("starts lines at the names in %j", (note, expected) => {
    const line = expected.split("\n").length - 1;
    expect(startLinesAtNames(note, 0)).toEqual({ note: expected, line });
    expect(startLinesAtNames(chosen(note), 0)).toEqual({ note: chosen(expected), line });
    expect(splitCapture(expected, roster).question).not.toMatchObject({
      kind: "name_inside",
    });
  });

  it("changes only the line that was asked about", () => {
    const note = "@mary read\nbeside @jeff\n@owen near @nina";
    expect(startLinesAtNames(note, 1)).toEqual({
      note: "@mary read\nbeside\n@jeff\n@owen near @nina",
      line: 2,
    });
  });

  it("gives an unnamed line to the students above it", () => {
    const { note, line } = giveLineTo(
      "@[Mary](mary) @[jeff](jeff) read\n  then stopped\n@[Nina](nina) wrote",
      1,
      ["mary", "jeff"]
    );
    expect(line).toBe(1);
    expect(readComposerText(note)).toBe("@mary @jeff read\n@mary @jeff then stopped\n@nina wrote");
    expect(split(readComposerText(note))).toEqual({
      mary: "@mary read\nthen stopped",
      jeff: "@jeff read\nthen stopped",
      nina: "@nina wrote",
    });
  });

  it("gives an unnamed line to everyone by moving it above the names", () => {
    const { note, line } = giveLineToEveryone(
      "Warmup\n@mary read\nthen lunch\n@jeff wrote",
      2
    );
    expect(line).toBe(1);
    expect(note).toBe("Warmup\nthen lunch\n@mary read\n@jeff wrote");
    expect(split(note)).toEqual({
      mary: "@mary Warmup\nthen lunch\nread",
      jeff: "@jeff Warmup\nthen lunch\nwrote",
    });
  });
});

it("gives a line that starts with other words to the student it names", () => {
  const { note } = giveLineTo("Called home about @Mary today\n@Jeff read", 0, ["mary"]);
  expect(split(readComposerText(note))).toEqual({
    mary: "@mary Called home about @Mary today",
    jeff: "@Jeff read",
  });
});

describe("addStudent", () => {
  const add = (note: string, handle: string) =>
    readComposerText(addStudent(note, handle).note);

  it.each([
    ["the first student to what is already written", "read aloud", "@jeff read aloud"],
    ["another student beside names with nothing written", "@[Mary](mary) ", "@mary @jeff "],
    ["a line of their own after someone else's words", "@mary read aloud", "@mary read aloud\n@jeff "],
    ["to the empty line the teacher just started", "@mary read aloud\n", "@mary read aloud\n@jeff "],
    ["nothing that was already the first student's", "Refused to start\n@Mary left\n\n#behavior", "@mary Refused to start\n@Mary left\n\n@mary #behavior\n@jeff "],
  ])("adds %s", (_case, note, expected) => {
    expect(add(note, "jeff")).toBe(expected);
  });
});

describe("any note", () => {
  /** Repeatable, so a failure can be run again. */
  function randomFrom(seed: number) {
    let state = seed;
    return (limit: number) => {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      return Math.floor((state / 2_147_483_648) * limit);
    };
  }

  const PIECES = [
    "\n@Mary", "\n@jeff", "\n@Nina and @tessa", "\n", "@Owen", " @ ", " and",
    " needed", " help", " #math", "\n#exit-ticket", ",", ":", "&", "- ", " 8/10",
    " don't", " 😀", "\t",
  ];
  // An @ alone is only a character, such as in "@ 2pm".
  const isName = (word: string) => /^@\w/.test(word);
  const wordsOf = (text: string) =>
    text.split(/[\s,:&+/;]+/).filter((word) => word && !/^(and|-)$/i.test(word));

  it("reaches every student without losing, adding or crossing a word", () => {
    const random = randomFrom(20_261_231);
    let captured = 0;
    let asked = 0;
    for (let run = 0; run < 4_000; run += 1) {
      const note = Array.from(
        { length: 2 + random(14) },
        () => PIECES[random(PIECES.length)] + (random(4) ? " " : "")
      ).join("");
      const { shares, question } = splitCapture(note, roster);
      if (question) {
        asked += 1;
        continue;
      }
      if (shares.length < 2) continue;
      captured += 1;

      const typed = wordsOf(note).filter((word) => !isName(word));
      const received = shares.map(({ rawNote }) => wordsOf(rawNote));
      for (const word of typed) {
        expect(received.some((words) => words.includes(word)), note).toBe(true);
      }
      shares.forEach(({ handle, rawNote }, index) => {
        expect(rawNote.length, note).toBeLessThanOrEqual(note.length);
        for (const word of received[index]) {
          if (isName(word)) expect(word.toLowerCase(), note).toBe(`@${handle}`);
          else expect(typed, note).toContain(word);
        }
      });
    }
    expect(captured).toBeGreaterThan(200);
    expect(asked).toBeGreaterThan(200);
  });
});
