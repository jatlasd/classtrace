import {
  FILING_KEYS,
  localDateKey,
  type DraftContent,
  type DraftReviewChanges,
  type FilingKey,
  type FilingSource,
  type FilingValues,
} from "@/lib/drafts/draft-content";
import {
  buildValidatedEvidenceSummary,
  displayToInterpretationFields,
  joinFollowUpNotes,
  joinOptionalList,
  parseCommaSeparated,
  parseFollowUpNotes,
  parseTags,
  reviewDraft,
  type DraftPhotoState,
  type InterpretationFields,
} from "@/lib/evidence/capture-validation";
import type { ReviewedEvidenceInput } from "@/lib/evidence/save-validated-evidence";
import { formatTagLabel } from "@/lib/format-tag";
import { buildNoteDraft } from "@/lib/note-processing/build-note-draft";
import {
  draftToDisplay,
  type FilingReasons,
} from "@/lib/note-processing/draft-to-display";
import {
  resolveCaptureStudents,
  type CaptureRosterStudent,
} from "@/lib/students/resolve-capture-students";

/** One reading of a note: the values ClassTrace filled in, and why. */
type NoteReading = {
  note: string;
  mentions: string[];
  values: FilingValues;
  reasons: FilingReasons;
  suggestedFollowUps: string[];
};

type DraftStudent =
  | { status: "resolved"; student: CaptureRosterStudent }
  /** Chosen earlier, but not on the active roster this device has. */
  | { status: "unavailable" }
  | { status: "unmatched"; mention: string }
  | { status: "missing" };

const FILING_NOUNS: Record<FilingKey, string> = {
  evidenceType: "type",
  topic: "topic",
  performance: "performance",
  behavior: "behavior",
  tags: "tags",
  followUpNotes: "follow-up",
};

const HASHTAG_SAFE_TAG = /^[a-z0-9_-]+$/;

function formatTags(tags: string[]): string {
  return tags.map(formatTagLabel).join(", ");
}

function readNote(text: string): NoteReading {
  const draft = buildNoteDraft(text);
  const display = draftToDisplay(draft, []);
  const fields = displayToInterpretationFields(display);
  // A capture that only names a student gives ClassTrace nothing to read.
  const isBlank = !display.cleanText.trim();
  return {
    note: display.cleanText.trim(),
    mentions: draft.parsed.mentions,
    values: {
      evidenceType: isBlank ? "" : fields.evidenceType,
      topic: fields.topic ?? "",
      performance: fields.performance ?? "",
      behavior: joinOptionalList(fields.behavior),
      tags: formatTags(parseTags(joinOptionalList(fields.tags))),
      followUpNotes: joinFollowUpNotes(fields.followUpNotes),
    },
    reasons: isBlank ? {} : display.reasons,
    suggestedFollowUps: isBlank ? [] : display.suggestedFollowUps,
  };
}

/**
 * Reads an edited note with the same rules as a capture. Tags already on the
 * draft are the teacher's own filing, so they stay and still inform the
 * reading even when the new wording no longer includes them.
 */
function rereadNote({ note, tags: tagText }: FilingSource): NoteReading {
  const hashtags = parseTags(tagText).filter((tag) => HASHTAG_SAFE_TAG.test(tag));
  const next = readNote([note, ...hashtags.map(formatTagLabel)].join(" "));
  return {
    ...next,
    note,
    values: {
      ...next.values,
      tags: formatTags(parseTags(`${tagText},${next.values.tags}`)),
    },
  };
}

const readings = new WeakMap<DraftContent, NoteReading>();

/** The reading a draft's filing starts from. It is never stored. */
export function readDraft(content: DraftContent): NoteReading {
  const known = readings.get(content);
  if (known) return known;

  const captured = readNote(content.rawNote);
  const reading = content.reading
    ? { ...rereadNote(content.reading), mentions: captured.mentions }
    : captured;
  readings.set(content, reading);
  return reading;
}

function filingValues(content: DraftContent): FilingValues {
  return { ...readDraft(content).values, ...content.corrections };
}

/**
 * Editing the note never changes its filing on its own. When the new wording
 * would be read differently, the teacher decides whether to use that reading.
 */
export function offerReread(
  content: DraftContent
): { source: FilingSource; changes: string } | null {
  const reading = readDraft(content);
  const note = content.evidenceNote.trim();
  if (!note || note === reading.note) return null;

  const source = { note, tags: filingValues(content).tags };
  const next = rereadNote(source);
  const changes = FILING_KEYS.filter(
    (key) =>
      !(key in content.corrections) && next.values[key] !== reading.values[key]
  ).map((key) => next.values[key] || `no ${FILING_NOUNS[key]}`);
  return changes.length > 0 ? { source, changes: changes.join(", ") } : null;
}

/** Putting back what ClassTrace read removes the correction. */
export function correctFiling(
  content: DraftContent,
  key: FilingKey,
  value: string
): DraftReviewChanges {
  const corrections = { ...content.corrections };
  if (value === readDraft(content).values[key]) delete corrections[key];
  else corrections[key] = value;
  return { corrections };
}

/**
 * A chosen student who has left the roster must be chosen again. The draft
 * never falls back to the student named in the original note.
 */
export function resolveDraftStudent(
  content: DraftContent,
  roster: CaptureRosterStudent[]
): DraftStudent {
  if (content.rosterStudentId) {
    const student = roster.find(({ id }) => id === content.rosterStudentId);
    return student ? { status: "resolved", student } : { status: "unavailable" };
  }

  const mentioned = resolveCaptureStudents(readDraft(content).mentions, roster);
  if (mentioned.status === "resolved_one_student") {
    return { status: "resolved", student: mentioned.student };
  }
  return mentioned.status === "unresolved_student"
    ? { status: "unmatched", mention: mentioned.unresolvedMentions[0] }
    : { status: "missing" };
}

/** Whether a draft is about this student, and could not be about another. */
export function isDraftAbout(
  content: DraftContent,
  student: Pick<CaptureRosterStudent, "id" | "displayName" | "mentionHandle">
): boolean {
  return (
    resolveDraftStudent(content, [{ ...student, classGroupName: null }])
      .status === "resolved"
  );
}

function toInterpretationFields(
  values: FilingValues,
  studentName: string
): InterpretationFields {
  const behavior = parseCommaSeparated(values.behavior);
  return {
    students: [studentName],
    evidenceType: values.evidenceType,
    topic: values.topic.trim() || undefined,
    performance: values.performance.trim() || undefined,
    behavior: behavior.length > 0 ? behavior : undefined,
    tags: parseTags(values.tags),
    followUpNotes: parseFollowUpNotes(values.followUpNotes),
  };
}

/** Everything a list or an editor needs to show about one draft. */
export function describeDraft(
  content: DraftContent,
  {
    roster,
    photo,
    earliestDate,
    studentChanging = false,
    today = localDateKey(),
  }: {
    roster: CaptureRosterStudent[];
    photo: DraftPhotoState;
    earliestDate: string;
    /** The teacher has started choosing someone else and has not finished. */
    studentChanging?: boolean;
    today?: string;
  }
) {
  const reading = readDraft(content);
  const values = filingValues(content);
  const draftStudent = resolveDraftStudent(content, roster);
  const student =
    draftStudent.status === "resolved" ? draftStudent.student : undefined;
  const evidenceNote = content.evidenceNote.trim();
  const fields = toInterpretationFields(values, student?.displayName ?? "");
  const review = reviewDraft({
    studentResolved: Boolean(student),
    studentChanging,
    photo,
    evidenceNote,
    fields,
    dateValid:
      content.evidenceDate >= earliestDate && content.evidenceDate <= today,
  });

  return {
    ...review,
    draftStudent,
    student,
    evidenceNote,
    values,
    readValues: reading.values,
    reasons: reading.reasons,
    fields,
    // Suggestions respond to the capture as ClassTrace read it, so they go
    // once the teacher changes the note or performance they were based on.
    suggestedFollowUps:
      evidenceNote !== reading.note || "performance" in content.corrections
        ? []
        : reading.suggestedFollowUps,
  };
}

export type DraftDescription = ReturnType<typeof describeDraft>;

/** Describes a capture as it was written, which needs a student to be approved. */
export function describeCapture(
  content: DraftContent,
  student: CaptureRosterStudent | null
): DraftDescription {
  return describeDraft(content, {
    roster: student ? [student] : [],
    photo: content.photoId ? "ready" : "none",
    earliestDate: content.capturedOn,
  });
}

/** Exactly what the teacher is approving, in the form it is saved. */
export function toReviewedEvidence(
  content: DraftContent,
  { student, evidenceNote, fields, filing }: DraftDescription,
  timezoneOffsetMinutes: number
): ReviewedEvidenceInput | null {
  if (!student) return null;

  const hasFiling = Boolean(filing) || fields.followUpNotes.length > 0;
  return {
    rosterStudentId: student.id,
    evidenceDate: content.evidenceDate,
    evidenceDateOffsetMinutes: timezoneOffsetMinutes,
    evidenceNote: evidenceNote || undefined,
    summary: hasFiling ? buildValidatedEvidenceSummary(fields) : undefined,
    evidenceType: fields.evidenceType || undefined,
    topic: fields.topic,
    performance: fields.performance,
    behavior: fields.behavior,
    tags: fields.tags,
    followUpNotes: fields.followUpNotes,
  };
}
