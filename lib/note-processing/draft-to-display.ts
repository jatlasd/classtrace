import {
  resolveStudentMentions,
  type CaptureRosterStudent,
  type StudentMentionRef,
} from "@/lib/students/resolve-capture-students";
import { getSavedEvidenceClassificationByParserKey } from "@/lib/evidence/evidence-classifications";
import { ACADEMIC_DOMAINS, isFieldApplicable } from "./field-applicability";
import { buildEvidenceNotePrefill } from "./build-evidence-note-prefill";
import type { MatchResult, NoteDraft } from "./types";

export type DraftDisplay = {
  studentMentions: StudentMentionRef[];
  tags: string[];
  evidenceType: string;
  topic?: string;
  behavior?: string[];
  performance?: string;
  followUps: string[];
  needsReview: boolean;
  cleanText: string;
};

function formatValue(value: string): string {
  if (value === "unclear" || value === "not_applicable") return "";
  return value.replace(/_/g, " ");
}

function isVisibleMatch(match: MatchResult): boolean {
  return (
    match.value !== "unclear" &&
    match.value !== "not_applicable" &&
    formatValue(match.value).length > 0
  );
}

function evidenceTypeLabel(draft: NoteDraft): string {
  if (draft.noteType.value === "unclear") return "Unclear";

  return (
    getSavedEvidenceClassificationByParserKey(draft.noteType.value)?.label ??
    formatValue(draft.noteType.value)
  );
}

/**
 * Topic is saved and filtered by exact text, so a tied guess falls back to
 * the broader subject, or to no topic, rather than filing under the wrong one.
 */
function isConfidentMatch(match: MatchResult): boolean {
  return isVisibleMatch(match) && match.confidence !== "low";
}

function resolveTopic(draft: NoteDraft): string | undefined {
  const applicable = new Set(draft.applicableFields);

  if (isFieldApplicable("skill", applicable) && isConfidentMatch(draft.skill)) {
    return formatValue(draft.skill.value);
  }

  if (isConfidentMatch(draft.domain) && ACADEMIC_DOMAINS.has(draft.domain.value)) {
    return formatValue(draft.domain.value);
  }

  return undefined;
}

export function draftToDisplay(
  draft: NoteDraft,
  roster: CaptureRosterStudent[]
): DraftDisplay {
  const applicable = new Set(draft.applicableFields);
  const studentMentions = resolveStudentMentions(
    draft.parsed.mentions,
    roster
  );
  const hasUnresolved = studentMentions.some(
    (mention) => mention.status === "unresolved"
  );
  const tags = draft.parsed.tags;
  const evidenceType = evidenceTypeLabel(draft);
  const topic = resolveTopic(draft);

  let performance: string | undefined;
  if (
    isFieldApplicable("performance", applicable) &&
    isVisibleMatch(draft.performance)
  ) {
    performance = formatValue(draft.performance.value);
  }

  let behavior: string[] | undefined;
  if (isFieldApplicable("behavior", applicable)) {
    const values = draft.behavior
      .filter(isVisibleMatch)
      .map((match) => formatValue(match.value));
    if (values.length > 0) {
      behavior = values;
    }
  }

  return {
    studentMentions,
    tags,
    evidenceType,
    topic,
    behavior,
    performance,
    followUps: draft.suggestedFollowUps,
    needsReview: draft.needsTeacherValidation || hasUnresolved,
    cleanText: buildEvidenceNotePrefill(draft.parsed.rawNote),
  };
}
