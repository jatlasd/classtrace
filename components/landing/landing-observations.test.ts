import { expect, it } from "vitest";
import { HIDE_NOTES, KINDS, NINA_LATER, ROOM_EVIDENCE } from "./landing-observations";
import { fileNote } from "./note-filing";

it("files every saved note as ClassTrace would", () => {
  for (const { student, note, type } of ROOM_EVIDENCE) {
    expect([note, fileNote(`@${student.toLowerCase()} ${note}`).evidenceType]).toEqual([note, type]);
  }
});

it("prints every saved note on the elephant once, where the page looks for it", () => {
  expect(new Set(HIDE_NOTES).size).toBe(HIDE_NOTES.length);
  expect(HIDE_NOTES).not.toContain(undefined);
  for (const { student, note, place } of ROOM_EVIDENCE) {
    expect(HIDE_NOTES[place]).toBe(`${student}: ${note.replace(/\.$/, "")}`);
  }
});

it("shows six kinds of evidence, each with a note of its own", () => {
  expect(KINDS.every(({ entry }) => entry)).toBe(true);
  expect(new Set(KINDS.map(({ entry }) => entry.place)).size).toBe(KINDS.length);
});

it("leaves what Nina's notes add up to unsaid", () => {
  expect(NINA_LATER.map(({ note }) => note).join(" ")).not.toMatch(/progress|improv|independen|better at|needs less|grow/i);
});
