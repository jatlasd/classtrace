import { formatTagLabel, normalizeTag } from "@/lib/format-tag";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";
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

type InterpretationStudentValidation =
  | { status: "valid_one_student"; student: CaptureRosterStudent }
  | { status: "no_student" }
  | { status: "unresolved_student"; studentNames: string[] }
  | { status: "multiple_students"; studentNames: string[] };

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

export function validateSingleStudentForInterpretation(
  display: DraftDisplay
): InterpretationStudentValidation {
  if (display.studentMentions.length === 0) {
    return { status: "no_student" };
  }

  const unresolved = display.studentMentions
    .filter((ref) => ref.status === "unresolved")
    .map((ref) => ref.mention);

  if (unresolved.length > 0) {
    return { status: "unresolved_student", studentNames: unresolved };
  }

  const resolvedStudents = new Map(
    display.studentMentions
      .filter((ref) => ref.status === "resolved")
      .map((ref) => [ref.student.id, ref.student])
  );
  const students = [...resolvedStudents.values()];
  if (students.length !== 1) {
    return {
      status: "multiple_students",
      studentNames: students.map((student) => student.displayName),
    };
  }

  return { status: "valid_one_student", student: students[0] };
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

/** One-line "filed as" description shown while a draft is under review. */
export function formatFiling(fields: InterpretationFields): string {
  return [
    fields.evidenceType,
    fields.topic,
    fields.performance,
    ...(fields.behavior ?? []),
    ...fields.tags.map(formatTagLabel),
  ]
    .filter(Boolean)
    .join(" · ");
}

export type ApprovalBlocker =
  "student" | "evidence_type" | "content" | "date" | "photo";

export function reviewDraft({
  studentResolved,
  photoMissing,
  hasPhoto,
  evidenceNote,
  fields,
  dateValid = true,
}: {
  studentResolved: boolean;
  photoMissing: boolean;
  hasPhoto: boolean;
  evidenceNote: string;
  fields: InterpretationFields | null;
  dateValid?: boolean;
}) {
  const note = evidenceNote.trim();
  const photoOnly = hasPhoto && !note;
  let blocker: ApprovalBlocker | null = null;
  if (!studentResolved) {
    blocker = "student";
  } else if (photoMissing) {
    blocker = "photo";
  } else if (!note && !hasPhoto) {
    blocker = "content";
  } else if (
    !photoOnly &&
    (!fields?.evidenceType.trim() || fields.evidenceType === "Unclear")
  ) {
    blocker = "evidence_type";
  } else if (!dateValid) {
    blocker = "date";
  }

  const filing = fields ? formatFiling(fields) : "";
  return {
    blocker,
    filing,
    preview: {
      note: note ||
        (hasPhoto ? "Photo evidence without a note." : "Evidence note needed."),
      filing: filing || (photoOnly ? "Photo evidence" : ""),
      needsCorrection: blocker !== null,
    },
  };
}

export function parseCommaSeparated(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseTags(value: string): string[] {
  return parseCommaSeparated(value).map((tag) => normalizeTag(tag));
}

export function parseFollowUpNotes(value: string): string[] {
  return value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function joinOptionalList(values?: string[]): string {
  return values?.join(", ") ?? "";
}

export function joinFollowUpNotes(notes: string[]): string {
  return notes.join("\n");
}
