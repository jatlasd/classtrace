import {
  FILING_KEYS,
  type DraftContent,
  type FilingKey,
  type FilingSource,
} from "@/lib/drafts/draft-content";

/** Something a teacher can change on a draft, compared one at a time. */
export type DraftField =
  | "rosterStudentId"
  | "evidenceNote"
  | "evidenceDate"
  | "photoId"
  | FilingKey;

type Merged = {
  /** Both devices' work. Where they disagree, this keeps `mine`. */
  content: DraftContent;
  /** Changed to different values on each device, so only the teacher can choose. */
  conflicts: DraftField[];
};

function sourceKey(source: FilingSource | null): string {
  return source ? JSON.stringify([source.note, source.tags]) : "";
}

/** Combines two devices' changes to the version they both started from. */
export function mergeDrafts(
  base: DraftContent,
  mine: DraftContent,
  theirs: DraftContent
): Merged {
  const conflicts: DraftField[] = [];

  function merge<Value>(
    field: DraftField,
    baseValue: Value,
    myValue: Value,
    theirValue: Value
  ): Value {
    if (myValue === theirValue || theirValue === baseValue) return myValue;
    if (myValue === baseValue) return theirValue;
    conflicts.push(field);
    return myValue;
  }

  const corrections: DraftContent["corrections"] = {};
  const content: DraftContent = {
    ...mine,
    rosterStudentId: merge(
      "rosterStudentId",
      base.rosterStudentId,
      mine.rosterStudentId,
      theirs.rosterStudentId
    ),
    evidenceNote: merge(
      "evidenceNote",
      base.evidenceNote,
      mine.evidenceNote,
      theirs.evidenceNote
    ),
    evidenceDate: merge(
      "evidenceDate",
      base.evidenceDate,
      mine.evidenceDate,
      theirs.evidenceDate
    ),
    photoId: merge("photoId", base.photoId, mine.photoId, theirs.photoId),
    corrections,
  };

  for (const key of FILING_KEYS) {
    const value = merge(
      key,
      base.corrections[key],
      mine.corrections[key],
      theirs.corrections[key]
    );
    if (value !== undefined) corrections[key] = value;
  }

  // A teacher never sees the reading itself, so it is not theirs to settle. It
  // follows the note that was kept.
  const mineReread = sourceKey(mine.reading) !== sourceKey(base.reading);
  const theirsReread = sourceKey(theirs.reading) !== sourceKey(base.reading);
  if (
    theirsReread &&
    !conflicts.includes("evidenceNote") &&
    (!mineReread || content.evidenceNote !== mine.evidenceNote)
  ) {
    content.reading = theirs.reading;
  }

  return { content, conflicts };
}

export function sameField(
  left: DraftContent,
  right: DraftContent,
  field: DraftField
): boolean {
  switch (field) {
    case "rosterStudentId":
    case "evidenceNote":
    case "evidenceDate":
    case "photoId":
      return left[field] === right[field];
    default:
      return left.corrections[field] === right.corrections[field];
  }
}

/** Takes the other device's side of a conflict and keeps everything else. */
export function acceptTheirs(
  mine: DraftContent,
  theirs: DraftContent,
  fields: DraftField[]
): DraftContent {
  const content: DraftContent = { ...mine, corrections: { ...mine.corrections } };
  for (const field of fields) {
    switch (field) {
      case "rosterStudentId":
      case "photoId":
        content[field] = theirs[field];
        break;
      case "evidenceNote":
        content.evidenceNote = theirs.evidenceNote;
        content.reading = theirs.reading;
        break;
      case "evidenceDate":
        content.evidenceDate = theirs.evidenceDate;
        break;
      default: {
        const value = theirs.corrections[field];
        if (value === undefined) delete content.corrections[field];
        else content.corrections[field] = value;
      }
    }
  }
  return content;
}
