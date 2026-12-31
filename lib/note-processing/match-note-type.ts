import { isBehaviorCount } from "./extract-data-points";
import { ACADEMIC_DOMAINS } from "./field-applicability";
import { OFF_TASK_TALKING, PHYSICAL_HIT } from "./match-behavior";
import { QUIZ_EVENT, TEST_EVENT } from "./match-context";
import { READ_ALOUD_SUPPORT } from "./match-supports";
import { compileLexicon, matchLexicon, type ScoreBoost } from "./matcher-utils";
import { describeDataPoint } from "./quote-note";
import type { MatchResult, NoteAnalysis } from "./types";

export const NOTE_TYPE_LEXICON = compileLexicon({
  academic_check_in: [
    "checkin",
    "check in",
    "struggling",
    { phrase: "review", weight: 1, notBefore: ["peer"] },
    { phrase: "practice", weight: 1 },
    { phrase: "skill", weight: 1 },
    "still working on",
    { phrase: "working on", weight: 1 },
    { phrase: "confused", weight: 1 },
    { phrase: "understand", weight: 1 },
    "not getting",
    { phrase: "reteach", weight: 1 },
    { phrase: "did well", weight: 1 },
  ],
  behavior_observation: [
    "refused",
    "refusal",
    "arguing",
    "argued",
    "disruptive",
    "disrupted",
    "disruption",
    "off task",
    "shut down",
    "left seat",
    "out of seat",
    "redirected",
    "redirection",
    "calling out",
    "called out",
    OFF_TASK_TALKING,
    "distracted",
    "defiant",
    PHYSICAL_HIT,
    "kicked",
    "pushed",
    "yelled",
    "cursing",
    "swearing",
    "threw",
    "eloped",
    "meltdown",
    "tantrum",
    "dysregulated",
    "escalated",
    "would not start",
    "would not work",
    "head down",
    "sent to office",
    "office referral",
    "fighting",
    "teasing",
    "disrespectful",
    "noncompliant",
    "wandering",
    "left room",
    "without permission",
    "not sit still",
    "zoned out",
    "zoning out",
    "blurted",
    "interrupted",
    "interrupting",
    "horseplay",
    { phrase: "behavior", weight: 1 },
  ],
  communication_log: [
    "called home",
    "called mom",
    "called dad",
    "called parent",
    "called guardian",
    "emailed home",
    "emailed mom",
    "emailed dad",
    "emailed parent",
    "emailed guardian",
    "emailed family",
    "texted mom",
    "texted dad",
    "texted parent",
    "parent",
    "guardian",
    { phrase: "spoke with", weight: 1 },
    "parent contact",
    "contacted home",
    "contacted parent",
    "left voicemail",
    "phone call",
    "parent teacher conference",
    "parent meeting",
    "iep meeting",
    "504 meeting",
    "note home",
    "message home",
    "dojo message",
    "reached out",
    "progress report",
    { phrase: "principal", weight: 1 },
    { phrase: "admin", weight: 1 },
    { phrase: "counselor", weight: 1 },
    { phrase: "case manager", weight: 1 },
    { phrase: "mom", weight: 1 },
    { phrase: "dad", weight: 1 },
    { phrase: "family", weight: 1 },
  ],
  accommodation_log: [
    READ_ALOUD_SUPPORT,
    "read directions aloud",
    "read test aloud",
    "extended time",
    { phrase: "break", notAfter: ["down", "apart", "into", "it"] },
    { phrase: "chunked", exact: true },
    { phrase: "chunking", exact: true },
    "modified",
    "modified assignment",
    { phrase: "prompt", weight: 0.5, notBefore: ["writing", "journal", "essay"] },
    { phrase: "small group", weight: 0.5 },
    { phrase: "calm down", weight: 1 },
    "preferential seating",
    "fidget",
    "headphones",
    "sensory break",
    "movement break",
    "visual schedule",
    "graphic organizer",
    "word bank",
    "scribe",
    "multiplication chart",
    "fewer problems",
    "shortened assignment",
    "accommodation",
    "separate setting",
    "one on one",
    "sat with",
    { phrase: "modeled", weight: 1 },
    "reduced problems",
    "text to speech",
    "speech to text",
  ],
  assessment_observation: [
    QUIZ_EVENT,
    TEST_EVENT,
    "assessment",
    "exit ticket",
    "exit slip",
    "score",
    "unit test",
    "benchmark",
    "graded",
    "pretest",
    "post test",
    "checkpoint",
    { phrase: "mastered", weight: 1 },
  ],
  progress_monitoring: [
    { phrase: "progress", notAfter: ["report"] },
    "progress monitoring",
    { phrase: "data", weight: 0.5 },
    { phrase: "goal", weight: 1 },
    "iep goal",
    "trial",
    "accuracy",
    { phrase: "correct", weight: 1 },
    "baseline",
    "probe",
    "fluency probe",
    "dibels",
    "aimsweb",
    "running record",
    "data collection",
    // Comparison over time.
    "than last week",
    "than last time",
    "since last week",
    "as last week",
    "compared to last",
    "finally able",
    "better than",
    "now able to",
    "no longer needs",
  ],
  general_observation: [],
});

function dataBoosts({ dataPoints }: NoteAnalysis): ScoreBoost[] {
  const boosts: ScoreBoost[] = [];
  const progress = dataPoints.find(
    (point) =>
      point.kind === "rate" ||
      point.kind === "trend" ||
      (point.kind === "ratio" && point.trials)
  );
  const score = dataPoints.find(
    (point) =>
      point.kind === "percent" || (point.kind === "ratio" && !point.trials)
  );

  const behaviorCount = dataPoints.find((point) => isBehaviorCount(point, 2));

  if (progress) {
    boosts.push({
      key: "progress_monitoring",
      weight: 2,
      source: describeDataPoint(progress),
    });
  } else if (score) {
    boosts.push({
      key: "assessment_observation",
      weight: 2,
      source: describeDataPoint(score),
    });
  }
  if (behaviorCount) {
    boosts.push({
      key: "behavior_observation",
      weight: 1.5,
      source: describeDataPoint(behaviorCount),
    });
  }

  return boosts;
}

export function matchNoteType(analysis: NoteAnalysis): MatchResult {
  return matchLexicon(analysis, NOTE_TYPE_LEXICON, {
    fallbackKey: "general_observation",
    boosts: dataBoosts(analysis),
  });
}

/**
 * A note about academic work with no stronger type cue is a check-in on that
 * work, not a general observation. `general_observation` has no phrases, so
 * it only ever arrives here as the fallback.
 */
export function refineNoteTypeWithDomain(
  noteType: MatchResult,
  domain: MatchResult
): MatchResult {
  const isFallback = noteType.value === "general_observation";
  const isClearlyAcademic =
    ACADEMIC_DOMAINS.has(domain.value) && domain.confidence !== "low";
  if (!isFallback || !isClearlyAcademic) return noteType;

  return { value: "academic_check_in", confidence: "low", sources: domain.sources };
}
