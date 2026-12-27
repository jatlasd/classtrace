import { dateKeyAtOffset, isDateKey } from "@/lib/evidence/date-key";
import { buildEvidenceNotePrefill } from "@/lib/note-processing/build-evidence-note-prefill";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { isObject } from "@/lib/validation/is-object";

/** Counted from the capture. Editing a draft never extends it. */
export const DRAFT_LIFETIME_MS = 7 * 24 * 60 * 60_000;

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
 * Everything needed to resume one student's draft on another device. Filing
 * that ClassTrace reads from the note is recomputed, so only the teacher's own
 * corrections are held here.
 */
export type DraftContent = {
  /** The capture exactly as typed. It never changes after capture. */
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
  /** Names the attached photo. Its bytes stay on the device that added it. */
  photoId: string | null;
  /** The draft this split from, when two devices changed it at the same time. */
  versionOf: string | null;
};

/** The parts of a draft that review can change. */
export type DraftReviewChanges = Partial<
  Omit<DraftContent, "rawNote" | "capturedOn" | "versionOf">
>;

/** One saved state of an open draft, as every device sees it. */
export type DraftVersion = {
  id: string;
  revision: number;
  /** Chosen by the device that saved it, so that device can recognize its own save. */
  writeId: string;
  capturedAt: number;
  expiresAt: number;
  content: DraftContent;
};

/** Why a draft is no longer open. */
export type DraftEnding = "approved" | "discarded" | "expired";

export type DraftListing = {
  drafts: DraftVersion[];
  ended: { id: string; as: DraftEnding }[];
};

/** The draft is not in the state the device last saw. */
export type DraftMoved =
  | { status: "changed"; draft: DraftVersion }
  | { status: "ended"; as: DraftEnding };

/** `revision` is the one the device last saw, or 0 for a draft it never confirmed. */
export type SaveDraftRequest = {
  id: string;
  revision: number;
  writeId: string;
  /** How long ago the capture was made, so a wrong device clock does not matter. */
  ageMs: number;
  content: DraftContent;
};

export type SaveDraftResult =
  | { status: "saved"; revision: number; expiresAt: number }
  | { status: "rejected"; error: string }
  | DraftMoved;

export type DiscardDraftRequest = Pick<SaveDraftRequest, "id" | "revision">;

const IDENTIFIER = /^[A-Za-z0-9_-]{1,128}$/;

export function isDraftIdentifier(value: unknown): value is string {
  return typeof value === "string" && IDENTIFIER.test(value);
}

/** Zero means the server has not confirmed the draft yet. */
export function isDraftRevision(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) < 2 ** 31;
}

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

/** PostgreSQL cannot store a null character or half of a surrogate pair. */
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
  if (!isObject(value)) return null;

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
