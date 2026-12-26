import {
  mentionDisplayLabel,
  type StudentMentionRef,
} from "@/lib/students/student-mention-display";
import { resolveStudentMentionsFromRoster } from "@/lib/students/roster-display-bridge";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";
import { getSavedEvidenceClassificationByParserKey } from "@/lib/evidence/evidence-classifications";
import { ACADEMIC_DOMAINS, isFieldApplicable } from "./field-applicability";
import { buildEvidenceNotePrefill } from "./build-evidence-note-prefill";
import { PERFORMANCE_LEXICON } from "./match-performance";
import { BEHAVIOR_LEXICON } from "./match-behavior";
import type { MatchResult, MatchSource, NoteDraft } from "./types";

/** Why a value was filled in. `tentative` marks a guess without a clear cue. */
export type FilingReason = { sources: MatchSource[]; tentative: boolean };

export type FilingReasons = Partial<
  Record<"evidenceType" | "topic" | "performance" | "behavior", FilingReason>
>;

export type DraftDisplay = {
  studentMentions: StudentMentionRef[];
  tags: string[];
  evidenceType: string;
  topic?: string;
  behavior?: string[];
  performance?: string;
  /** The teacher's own follow-ups. Always empty until the teacher writes one. */
  followUps: string[];
  /** ClassTrace's prompts. Shown as hints and never saved with evidence. */
  suggestedFollowUps: string[];
  reasons: FilingReasons;
  needsReview: boolean;
  cleanText: string;
  summaryLine: string;
};

function formatValue(value: string): string {
  if (value === "unclear" || value === "not_applicable") return "";
  return value.replace(/_/g, " ");
}

export const PERFORMANCE_CHOICES = PERFORMANCE_LEXICON.keys.map(formatValue);
export const BEHAVIOR_CHOICES = BEHAVIOR_LEXICON.keys.map(formatValue);

function toReason(matches: MatchResult[]): FilingReason {
  return {
    sources: matches.flatMap((match) => match.sources),
    tentative: matches.every((match) => match.confidence === "low"),
  };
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

function resolveTopicMatch(draft: NoteDraft): MatchResult | undefined {
  const applicable = new Set(draft.applicableFields);

  if (isFieldApplicable("skill", applicable) && isConfidentMatch(draft.skill)) {
    return draft.skill;
  }

  if (isConfidentMatch(draft.domain) && ACADEMIC_DOMAINS.has(draft.domain.value)) {
    return draft.domain;
  }

  return undefined;
}

function buildSummaryLine(display: Omit<DraftDisplay, "summaryLine">): string {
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

export function draftToDisplay(
  draft: NoteDraft,
  roster: CaptureRosterStudent[]
): DraftDisplay {
  const applicable = new Set(draft.applicableFields);
  const studentMentions = resolveStudentMentionsFromRoster(
    draft.parsed.mentions,
    roster
  );
  const hasUnresolved = studentMentions.some(
    (mention) => mention.status === "unresolved"
  );
  const tags = draft.parsed.tags;
  const evidenceType = evidenceTypeLabel(draft);
  const topicMatch = resolveTopicMatch(draft);
  const topic = topicMatch && formatValue(topicMatch.value);
  const typeReason = toReason([draft.noteType]);
  // Academic work with no stronger cue is filed as a check-in on that subject.
  // That rule is dependable, so it is not presented to the teacher as a guess.
  const typeFollowsSubject = draft.noteType.sources === draft.domain.sources;
  const reasons: FilingReasons = {
    evidenceType: {
      ...typeReason,
      tentative: typeReason.tentative && !typeFollowsSubject,
    },
    topic: topicMatch && toReason([topicMatch]),
  };

  let performance: string | undefined;
  if (
    isFieldApplicable("performance", applicable) &&
    isVisibleMatch(draft.performance)
  ) {
    performance = formatValue(draft.performance.value);
    reasons.performance = toReason([draft.performance]);
  }

  let behavior: string[] | undefined;
  if (isFieldApplicable("behavior", applicable)) {
    const matches = draft.behavior.filter(isVisibleMatch);
    if (matches.length > 0) {
      behavior = matches.map((match) => formatValue(match.value));
      reasons.behavior = toReason(matches);
    }
  }

  const display: Omit<DraftDisplay, "summaryLine"> = {
    studentMentions,
    tags,
    evidenceType,
    topic,
    behavior,
    performance,
    followUps: [],
    suggestedFollowUps: draft.suggestedFollowUps,
    reasons,
    needsReview: draft.needsTeacherValidation || hasUnresolved,
    cleanText: buildEvidenceNotePrefill(draft.parsed.rawNote),
  };

  return {
    ...display,
    summaryLine: buildSummaryLine(display),
  };
}
