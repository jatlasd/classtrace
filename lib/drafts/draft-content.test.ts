import { describe, expect, it } from "vitest";
import {
  createDraftContent,
  DRAFT_FORMAT,
  FILING_KEYS,
  parseDraftContent,
  sameDraftContent,
} from "@/lib/drafts/draft-content";
import { isDraftIdentifier, isDraftRevision } from "@/lib/drafts/draft-sync";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const content = {
  ...createDraftContent({
    rawNote: "@Mary solved two problems #math",
    capturedAt: new Date(2026, 11, 26, 9).getTime(),
    rosterStudentId: "student_mary",
    photoId: null,
  }),
  reading: { note: "Solved two problems.", tags: "#math" },
  corrections: { topic: "fractions", behavior: "" },
};

describe("draft content", () => {
  it("starts from the capture, on the day it was made", () => {
    expect(content).toMatchObject({
      rawNote: "@Mary solved two problems #math",
      capturedOn: "2026-12-26",
      evidenceDate: "2026-12-26",
      evidenceNote: "solved two problems #math",
    });
  });

  it("survives being stored and read back, including a removed value", () => {
    const stored = JSON.parse(JSON.stringify(content));
    expect(parseDraftContent(stored)).toEqual(content);
    expect(sameDraftContent(content, stored)).toBe(true);
  });

  it("keeps unfinished work that could not be approved yet", () => {
    const unfinished = { ...content, evidenceDate: "", evidenceNote: "" };
    expect(parseDraftContent(unfinished)).toEqual(unfinished);
  });

  it.each([
    ["nothing", null],
    ["a missing field", { ...content, evidenceNote: undefined }],
    ["a note that is too long", {
      ...content,
      evidenceNote: "a".repeat(INPUT_LIMITS.draftNote + 1),
    }],
    ["a correction that is too long", {
      ...content,
      corrections: { topic: "a".repeat(INPUT_LIMITS.draftField + 1) },
    }],
    ["an unknown correction", { ...content, corrections: { grade: "A" } }],
    ["a correction that is not text", { ...content, corrections: { topic: 1 } }],
    ["an impossible date", { ...content, evidenceDate: "2026-02-31" }],
    ["no capture day", { ...content, capturedOn: "" }],
    ["a malformed student", { ...content, rosterStudentId: "a b" }],
    ["photo data in place of a photo's name", {
      ...content,
      photoId: "data:image/webp;base64,AAAA",
    }],
    ["a malformed original", { ...content, versionOf: "a b" }],
    ["a malformed reading", { ...content, reading: { note: "Solved it." } }],
  ])("refuses %s", (_, value) => {
    expect(parseDraftContent(value)).toBeNull();
  });

  it("has a new format number whenever its fields change", () => {
    // An older page saves a draft back with only the fields it knows. To change
    // this list, raise DRAFT_FORMAT and keep reading every earlier format.
    expect({
      format: DRAFT_FORMAT,
      fields: Object.keys(content).sort(),
      filing: [...FILING_KEYS].sort(),
    }).toEqual({
      format: 1,
      fields: [
        "capturedOn",
        "corrections",
        "evidenceDate",
        "evidenceNote",
        "photoId",
        "rawNote",
        "reading",
        "rosterStudentId",
        "versionOf",
      ],
      filing: [
        "behavior",
        "evidenceType",
        "followUpNotes",
        "performance",
        "tags",
        "topic",
      ],
    });
  });

  it("reads the format before numbers and its own, and refuses a newer one", () => {
    expect(parseDraftContent({ ...content, format: DRAFT_FORMAT })).toEqual(content);
    for (const format of [DRAFT_FORMAT + 1, "1", null]) {
      expect(parseDraftContent({ ...content, format })).toBeNull();
    }
  });

  it("drops fields it does not know", () => {
    expect(parseDraftContent({ ...content, photoBytes: "AAAA" })).toEqual(content);
  });

  it("removes characters that approved evidence cannot hold", () => {
    expect(
      parseDraftContent({ ...content, evidenceNote: "Solved\u0000 it \ud83d" })
    ).toMatchObject({ evidenceNote: "Solved it \ufffd" });
  });

  it("tells every kind of review change apart", () => {
    for (const change of [
      { rosterStudentId: "student_jeff" },
      { evidenceNote: "Solved three." },
      { evidenceDate: "2026-12-25" },
      { photoId: "photo_1" },
      { reading: null },
      { corrections: { topic: "fractions" } },
    ]) {
      expect(sameDraftContent(content, { ...content, ...change })).toBe(false);
    }
  });

  it("bounds identifiers and revisions", () => {
    expect(isDraftIdentifier("draft_1")).toBe(true);
    expect(isDraftIdentifier("")).toBe(false);
    expect(isDraftIdentifier("../draft")).toBe(false);
    expect(isDraftIdentifier("a".repeat(129))).toBe(false);
    expect([0, 1, 2 ** 31 - 1].every(isDraftRevision)).toBe(true);
    expect([-1, 1.5, 2 ** 31, "1", null].some(isDraftRevision)).toBe(false);
  });
});
