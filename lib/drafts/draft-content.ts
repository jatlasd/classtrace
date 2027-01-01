import "client-only";

import { isDraftIdentifier } from "@/lib/drafts/draft-sync";
import { dateKeyAtOffset, isDateKey } from "@/lib/evidence/date-key";
import { buildEvidenceNotePrefill } from "@/lib/note-processing/build-evidence-note-prefill";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { isObject } from "@/lib/validation/is-object";

/**
 * Which fields a stored draft can hold. A draft can outlive the release that
 * saved it by seven days, and another device may still run the release before.
 * Raise this whenever `DraftContent` or the record a browser keeps changes, in
 * its fields or in what one of them means, so an older page leaves the draft
 * alone instead of saving it back wrong. Keep reading every earlier number.
 * `context/architecture.md` has the steps and what a rollback does.
 */
export const DRAFT_FORMAT = 1;

/** Drafts saved before the number was added have the first format. */
export function canReadDraftFormat(format: unknown = 1): boolean {
  return typeof format === "number" && format <= DRAFT_FORMAT;
}

/** Filing is held as the text a teacher would type to correct it. */
export const FILING_KEYS = [
  "evidenceType",
  "topic",
  "performance",
  "behavior",
  "tags",
  "followUpNotes",
] as const;

export type FilingKey = (typeof FILING_KEYS)[number];
export type FilingValues = Record<FilingKey, string>;

/** Note wording, and the tags already on the draft, that a filing was read from. */
export type FilingSource = { note: string; tags: string };

/**
 * Everything needed to resume one student's draft on another device. It exists
 * only on devices: `sealed-draft.ts` encrypts it before it leaves one. Filing
 * that ClassTrace reads from the note is recomputed, so only the teacher's own
 * corrections are held here.
 */
export type DraftContent = {
  /**
   * The capture as typed, without the @ names of other students it was also
   * for. It never changes after capture.
   */
  rawNote: string;
  /** Calendar day of the capture where it was made. It never changes either. */
  capturedOn: string;
  /** Kept once a student is known, so nothing else can move the draft. */
  rosterStudentId: string | null;
  evidenceNote: string;
  /** Null until the teacher asks for an edited note to be read again. */
  reading: FilingSource | null;
  corrections: Partial<FilingValues>;
  evidenceDate: string;
  /** Names the attached photo. Its bytes are sealed and sent separately. */
  photoId: string | null;
  /** The draft this split from, when two devices changed it at the same time. */
  versionOf: string | null;
};

/** The parts of a draft that review can change. */
export type DraftReviewChanges = Partial<
  Omit<DraftContent, "rawNote" | "capturedOn" | "versionOf">
>;

export function localDateKey(timestamp = Date.now()): string {
  const date = new Date(timestamp);
  return dateKeyAtOffset(date, date.getTimezoneOffset());
}

export function createDraftContent({
  rawNote,
  capturedAt,
  rosterStudentId,
  photoId,
}: {
  rawNote: string;
  capturedAt: number;
  rosterStudentId: string | null;
  photoId: string | null;
}): DraftContent {
  const capturedOn = localDateKey(capturedAt);
  return {
    rawNote,
    capturedOn,
    rosterStudentId,
    evidenceNote: buildEvidenceNotePrefill(rawNote),
    reading: null,
    corrections: {},
    evidenceDate: capturedOn,
    photoId,
    versionOf: null,
  };
}

function sameSource(left: FilingSource | null, right: FilingSource | null): boolean {
  if (!left || !right) return left === right;
  return left.note === right.note && left.tags === right.tags;
}

/** The capture itself never changes, so only the review is compared. */
export function sameDraftContent(left: DraftContent, right: DraftContent): boolean {
  return (
    left === right ||
    (left.rosterStudentId === right.rosterStudentId &&
      left.evidenceNote === right.evidenceNote &&
      left.evidenceDate === right.evidenceDate &&
      left.photoId === right.photoId &&
      sameSource(left.reading, right.reading) &&
      FILING_KEYS.every((key) => left.corrections[key] === right.corrections[key]))
  );
}

/** Approved text cannot hold a null character or half of a surrogate pair. */
function storableText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string" || value.length > maxLength) return null;
  return value.replaceAll("\u0000", "").toWellFormed();
}

function parseCorrections(value: unknown): Partial<FilingValues> | null {
  if (!isObject(value)) return null;
  const corrections: Partial<FilingValues> = {};
  for (const [key, text] of Object.entries(value)) {
    const filingKey = FILING_KEYS.find((candidate) => candidate === key);
    const correction = storableText(text, INPUT_LIMITS.draftField);
    if (!filingKey || correction === null) return null;
    corrections[filingKey] = correction;
  }
  return corrections;
}

function parseSource(value: unknown): FilingSource | null | undefined {
  if (value === null) return null;
  if (!isObject(value)) return undefined;
  const note = storableText(value.note, INPUT_LIMITS.draftNote);
  const tags = storableText(value.tags, INPUT_LIMITS.draftField);
  return note === null || tags === null ? undefined : { note, tags };
}

/** Accepts only a complete draft within limits, or returns null. */
export function parseDraftContent(value: unknown): DraftContent | null {
  if (!isObject(value) || !canReadDraftFormat(value.format)) return null;

  const { capturedOn, rosterStudentId, evidenceDate, photoId, versionOf } = value;
  const rawNote = storableText(value.rawNote, INPUT_LIMITS.draftNote);
  const evidenceNote = storableText(value.evidenceNote, INPUT_LIMITS.draftNote);
  const reading = parseSource(value.reading);
  const corrections = parseCorrections(value.corrections);

  if (
    rawNote === null ||
    evidenceNote === null ||
    reading === undefined ||
    corrections === null ||
    typeof capturedOn !== "string" ||
    !isDateKey(capturedOn) ||
    typeof evidenceDate !== "string" ||
    // A cleared date is unfinished work, not an invalid draft.
    (evidenceDate !== "" && !isDateKey(evidenceDate)) ||
    (rosterStudentId !== null && !isDraftIdentifier(rosterStudentId)) ||
    (photoId !== null && !isDraftIdentifier(photoId)) ||
    (versionOf !== null && !isDraftIdentifier(versionOf))
  ) {
    return null;
  }

  return {
    rawNote,
    capturedOn,
    rosterStudentId,
    evidenceNote,
    reading,
    corrections,
    evidenceDate,
    photoId,
    versionOf,
  };
}
