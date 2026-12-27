import { formatTagLabel, normalizeTag } from "@/lib/format-tag";
import type { DraftDisplay } from "@/lib/note-processing/draft-to-display";

export type InterpretationFields = {
  students: string[];
  evidenceType: string;
  topic?: string;
  performance?: string;
  behavior?: string[];
  tags: string[];
  followUpNotes: string[];
};

export function displayToInterpretationFields(
  display: DraftDisplay
): InterpretationFields {
  return {
    students: display.studentMentions.map((ref) =>
      ref.status === "resolved" ? ref.student.displayName : ref.mention
    ),
    evidenceType: display.evidenceType,
    topic: display.topic,
    performance: display.performance,
    behavior: display.behavior ? [...display.behavior] : undefined,
    tags: [...display.tags],
    followUpNotes: [...display.followUps],
  };
}

export function buildValidatedEvidenceSummary(
  fields: InterpretationFields
): string {
  const parts: string[] = [];
  const student = fields.students[0]?.trim();

  if (student) {
    parts.push(student);
  }

  if (fields.topic?.trim()) {
    parts.push(fields.topic.trim());
  }

  if (fields.performance?.trim()) {
    parts.push(fields.performance.trim());
  }

  if (fields.behavior && fields.behavior.length > 0) {
    parts.push(fields.behavior.join(", "));
  }

  if (fields.evidenceType.trim()) {
    parts.push(fields.evidenceType.trim());
  }

  return parts.join(" · ");
}

/**
 * One-line "filed as" description shown while a draft is under review. Tags
 * are lowercase because that is how they are saved.
 */
export function formatFiling(fields: InterpretationFields): string {
  return [
    fields.evidenceType,
    fields.topic,
    fields.performance,
    ...(fields.behavior ?? []),
    ...fields.tags.map((tag) => formatTagLabel(tag).toLowerCase()),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Whether a draft's photo can be reviewed on this device. */
export type DraftPhotoState = "none" | "loading" | "ready" | "elsewhere";

export type ApprovalBlocker =
  | "student"
  | "student_change"
  | "photo_loading"
  | "photo"
  | "content"
  | "evidence_type"
  | "date";

/** How a draft list names what the teacher still has to settle. */
const BLOCKER_ATTENTION: Record<ApprovalBlocker, string> = {
  student: "Needs a student",
  student_change: "Changing student",
  photo_loading: "Loading photo",
  photo: "Photo not here",
  content: "Needs a note",
  evidence_type: "Needs a type",
  date: "Needs a date",
};

export function reviewDraft({
  studentResolved,
  studentChanging = false,
  photo,
  evidenceNote,
  fields,
  dateValid = true,
}: {
  studentResolved: boolean;
  /** The teacher has started choosing someone else and has not finished. */
  studentChanging?: boolean;
  photo: DraftPhotoState;
  evidenceNote: string;
  fields: InterpretationFields;
  dateValid?: boolean;
}) {
  const note = evidenceNote.trim();
  const hasPhoto = photo !== "none";
  const photoOnly = hasPhoto && !note;
  let blocker: ApprovalBlocker | null = null;
  if (!studentResolved) {
    blocker = "student";
  } else if (studentChanging) {
    blocker = "student_change";
  } else if (photo === "loading") {
    blocker = "photo_loading";
  } else if (photo === "elsewhere") {
    blocker = "photo";
  } else if (!note && !hasPhoto) {
    blocker = "content";
  } else if (
    !photoOnly &&
    (!fields.evidenceType.trim() || fields.evidenceType === "Unclear")
  ) {
    blocker = "evidence_type";
  } else if (!dateValid) {
    blocker = "date";
  }

  const filing = formatFiling(fields);
  return {
    blocker,
    filing,
    photoOnly,
    preview: {
      note: note ||
        (hasPhoto ? "Photo evidence without a note." : "Evidence note needed."),
      filing: filing || (photoOnly ? "Photo evidence" : ""),
      /** What is still unsettled, or empty when it can be approved. */
      attention: blocker ? BLOCKER_ATTENTION[blocker] : "",
    },
  };
}

export function parseCommaSeparated(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Tags are saved in lowercase, so review shows them that way too. */
export function parseTags(value: string): string[] {
  const tags = value
    .split(/,|\s(?=#)/)
    .map((tag) => normalizeTag(tag).toLowerCase())
    .filter(Boolean);
  return [...new Set(tags)];
}

/** Each line is one follow-up. A comma stays inside the teacher's sentence. */
export function parseFollowUpNotes(value: string): string[] {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function joinOptionalList(values?: string[]): string {
  return values?.join(", ") ?? "";
}

export function joinFollowUpNotes(notes: string[]): string {
  return notes.join("\n");
}
