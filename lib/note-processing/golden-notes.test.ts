import { describe, expect, it } from "vitest";
import { buildNoteDraft } from "./build-note-draft";
import { draftToDisplay } from "./draft-to-display";
import { displayToInterpretationFields } from "@/lib/evidence/capture-validation";
import { GOLDEN_NOTES } from "./golden-notes.fixture";

const ROSTER = [
  "Jeremy",
  "Stacy",
  "Jeff",
  "Mary",
  "Nina",
  "Caleb",
  "Owen",
  "Tessa",
  "Jonah",
  "Iris",
  "Rowan",
  "Eli",
  "Lena",
  "Miles",
].map((name) => ({
  id: `student-${name.toLowerCase()}`,
  displayName: name,
  mentionHandle: name.toLowerCase(),
  classGroupName: null,
}));

describe.each(Object.entries(GOLDEN_NOTES))("golden notes: %s", (_group, rows) => {
  it.each(rows)("$note", ({ note, expect: expected }) => {
    const draft = buildNoteDraft(note);
    const display = draftToDisplay(draft, ROSTER);
    const behavior = display.behavior ?? [];

    if (expected.evidenceType !== undefined) {
      expect(display.evidenceType).toBe(expected.evidenceType);
    }
    if (expected.domain !== undefined) {
      expect(draft.domain.value).toBe(expected.domain);
    }
    if (expected.topic !== undefined) {
      expect(display.topic).toBe(expected.topic ?? undefined);
    }
    if (expected.performance !== undefined) {
      expect(display.performance).toBe(expected.performance ?? undefined);
    }
    if (expected.behavior) {
      expect(behavior).toEqual(expect.arrayContaining(expected.behavior));
    }
    for (const value of expected.notBehavior ?? []) {
      expect(behavior).not.toContain(value.replace(/_/g, " "));
      expect(draft.behavior.map((match) => match.value)).not.toContain(value);
    }
    if (expected.supports) {
      expect(draft.supports.map((match) => match.value)).toEqual(
        expected.supports
      );
    }
    if (expected.context !== undefined) {
      expect(draft.context.value).toBe(expected.context);
    }
    if (expected.severity !== undefined) {
      expect(draft.severity.value).toBe(expected.severity);
    }
    if (expected.communication !== undefined) {
      expect(draft.communication.value).toBe(expected.communication);
    }
    if (expected.evidenceQuality !== undefined) {
      expect(draft.evidenceQuality.value).toBe(expected.evidenceQuality);
    }
    if (expected.suggestedFollowUps !== undefined) {
      expect(display.suggestedFollowUps).toEqual(expected.suggestedFollowUps);
    }
    expect(display.followUps).toEqual([]);
    expect(displayToInterpretationFields(display).followUpNotes).toEqual([]);
    if (expected.needsReview !== undefined) {
      expect(display.needsReview).toBe(expected.needsReview);
    }
  });
});
