import { analyzeNote } from "./analyze-note";
import { matchBehavior } from "./match-behavior";
import { matchCommunication } from "./match-communication";
import { matchContext } from "./match-context";
import { matchDomain } from "./match-domain";
import { matchEvidenceQuality } from "./match-evidence-quality";
import { matchNoteType, refineNoteTypeWithDomain } from "./match-note-type";
import {
  inferPerformanceFromSupports,
  matchPerformance,
} from "./match-performance";
import { matchSeverity } from "./match-severity";
import { matchSkill, refineDomainWithSkill } from "./match-skill";
import { matchSupports } from "./match-supports";
import { notApplicableResult } from "./matcher-utils";
import { parseRawNote } from "./parse-raw-note";
import {
  applicableFieldsArray,
  getApplicableFields,
  isFieldApplicable,
} from "./field-applicability";
import type { MatchResult, NoteDraft, NoteFieldKey } from "./types";

/** Where something happened matters most for assessed or monitored work. */
const SETTING_SENSITIVE_NOTE_TYPES = new Set([
  "assessment_observation",
  "progress_monitoring",
]);

function buildSuggestedFollowUps(
  applicable: Set<NoteFieldKey>,
  noteType: MatchResult,
  performance: MatchResult,
  skill: MatchResult,
  context: MatchResult,
  evidenceQuality: MatchResult
): string[] {
  const followUps: string[] = [];

  if (evidenceQuality.value === "low_detail") {
    followUps.push(
      "Add a specific observation (what happened, when, outcome)"
    );
  }

  if (
    isFieldApplicable("performance", applicable) &&
    performance.value === "struggling"
  ) {
    followUps.push("Consider reteach or small-group support");
  }

  if (
    SETTING_SENSITIVE_NOTE_TYPES.has(noteType.value) &&
    isFieldApplicable("skill", applicable) &&
    isFieldApplicable("context", applicable) &&
    skill.value !== "unclear" &&
    context.value === "unclear"
  ) {
    followUps.push(
      "Note where this occurred (warmup, quiz, homework, etc.)"
    );
  }

  return followUps;
}

function computeNeedsTeacherValidation(
  applicable: Set<NoteFieldKey>,
  fields: { key: NoteFieldKey; match: MatchResult }[]
): boolean {
  return fields
    .filter(({ key }) => isFieldApplicable(key, applicable))
    .filter(({ match }) => match.value !== "not_applicable")
    .some(
      (field) =>
        field.match.value === "unclear" || field.match.confidence !== "high"
    );
}

export function buildNoteDraft(rawNote: string): NoteDraft {
  const parsed = parseRawNote(rawNote);
  const analysis = analyzeNote(parsed);

  const domain = refineDomainWithSkill(analysis, matchDomain(analysis));
  const noteType = refineNoteTypeWithDomain(matchNoteType(analysis), domain);
  const applicable = getApplicableFields(noteType, domain);

  const skill = isFieldApplicable("skill", applicable)
    ? matchSkill(analysis, domain)
    : notApplicableResult();
  const context = matchContext(analysis);
  const supports = isFieldApplicable("supports", applicable)
    ? matchSupports(analysis)
    : [];
  const performance = isFieldApplicable("performance", applicable)
    ? inferPerformanceFromSupports(matchPerformance(analysis), supports)
    : notApplicableResult();
  const behavior = isFieldApplicable("behavior", applicable)
    ? matchBehavior(analysis)
    : [];
  const communication = isFieldApplicable("communication", applicable)
    ? matchCommunication(analysis)
    : notApplicableResult();
  const severity = isFieldApplicable("severity", applicable)
    ? matchSeverity(analysis)
    : notApplicableResult();
  const evidenceQuality = matchEvidenceQuality(analysis);

  const suggestedFollowUps = buildSuggestedFollowUps(
    applicable,
    noteType,
    performance,
    skill,
    context,
    evidenceQuality
  );

  const needsTeacherValidation =
    noteType.value === "unclear" ||
    noteType.confidence !== "high" ||
    domain.value === "unclear" ||
    domain.confidence !== "high" ||
    computeNeedsTeacherValidation(applicable, [
      { key: "skill", match: skill },
      { key: "performance", match: performance },
      { key: "context", match: context },
      { key: "communication", match: communication },
      { key: "severity", match: severity },
      { key: "evidenceQuality", match: evidenceQuality },
    ]);

  return {
    parsed,
    applicableFields: applicableFieldsArray(applicable),
    noteType,
    domain,
    skill,
    performance,
    context,
    supports,
    behavior,
    communication,
    severity,
    evidenceQuality,
    suggestedFollowUps,
    needsTeacherValidation,
  };
}
