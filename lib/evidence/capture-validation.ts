import { normalizeTag } from "@/lib/format-tag";
import { draftToDisplay, type DraftDisplay } from "@/lib/note-processing/draft-to-display";
import type { NoteDraft } from "@/lib/note-processing/types";
import {
  mentionDisplayLabel,
  type StudentMentionRef,
} from "@/lib/students/student-mention-display";
import {
  resolveStudentNamesFromRoster,
} from "@/lib/students/roster-display-bridge";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";

export type InterpretationFields = {
  students: string[];
  evidenceType: string;
  topic?: string;
  performance?: string;
  behavior?: string[];
  tags: string[];
  followUpNotes: string[];
};

export type CaptureValidation =
  | { status: "pending" }
  | {
      status: "validated";
      fields: InterpretationFields;
      evidenceNote?: string;
      validatedAt?: number;
      savedEvidenceId?: string;
      savedAt?: number;
    };

export type ResolvedCaptureDisplay = DraftDisplay & {
  validationStatus: "pending" | "validated";
};

export type InterpretationStudentValidation =
  | { status: "valid_one_student"; studentId: string; studentName: string }
  | { status: "no_student" }
  | { status: "unresolved_student"; studentNames: string[] }
  | { status: "multiple_students"; studentNames: string[] };

function buildSummaryLine(
  display: Omit<DraftDisplay, "summaryLine">
): string {
  const parts: string[] = [];

  if (display.studentMentions.length > 0) {
    parts.push(display.studentMentions.map(mentionDisplayLabel).join(", "));
  }

  if (display.topic) {
    parts.push(display.topic);
  }

  if (display.performance) {
    parts.push(display.performance);
  }

  if (display.behavior && display.behavior.length > 0) {
    parts.push(display.behavior.join(", "));
  }

  parts.push(display.evidenceType);

  return parts.join(" · ");
}

function studentMentionsFromNames(
  names: string[],
  roster: CaptureRosterStudent[]
): StudentMentionRef[] {
  return resolveStudentNamesFromRoster(names, roster);
}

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
  const resolvedMentions = [...resolvedStudents.values()];
  const resolvedNames = resolvedMentions.map((student) => student.displayName);

  if (resolvedNames.length !== 1) {
    return { status: "multiple_students", studentNames: resolvedNames };
  }

  const student = resolvedMentions[0];

  return {
    status: "valid_one_student",
    studentId: student.id,
    studentName: student.displayName,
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

export function parseCommaSeparated(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseStudentNames(value: string): string[] {
  return parseCommaSeparated(value).map((name) => name.replace(/^@/, ""));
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

export function resolveCaptureDisplay(
  draft: NoteDraft,
  validation: CaptureValidation | undefined,
  roster: CaptureRosterStudent[]
): ResolvedCaptureDisplay {
  const base = draftToDisplay(draft, roster);

  if (validation?.status !== "validated") {
    return {
      ...base,
      validationStatus: "pending",
    };
  }

  const { fields } = validation;
  const studentMentions = studentMentionsFromNames(fields.students, roster);
  const hasUnresolved = studentMentions.some(
    (mention) => mention.status === "unresolved"
  );

  const display: Omit<DraftDisplay, "summaryLine"> = {
    studentMentions,
    tags: fields.tags,
    evidenceType: fields.evidenceType,
    topic: fields.topic,
    performance: fields.performance,
    behavior: fields.behavior,
    followUps: fields.followUpNotes,
    suggestedFollowUps: [],
    reasons: {},
    needsReview: hasUnresolved,
    cleanText: validation.evidenceNote ?? base.cleanText,
  };

  return {
    ...display,
    summaryLine: buildSummaryLine(display),
    validationStatus: "validated",
  };
}
