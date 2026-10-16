import { isBehaviorCount } from "./extract-data-points";
import { compileLexicon, matchLexicon, type ScoreBoost } from "./matcher-utils";
import type { MatchResult, NoteAnalysis } from "./types";

const NOTE_TYPE_LEXICON = compileLexicon({
  academic_check_in: [
    "checkin",
    "check-in",
    "struggling",
    "review",
    "practice",
    "skill",
    "still working on",
  ],
  behavior_observation: [
    "refused",
    "arguing",
    "disruptive",
    "off task",
    "shut down",
    "left seat",
    "redirected",
  ],
  communication_log: [
    "called home",
    "emailed mom",
    "emailed dad",
    "parent",
    "guardian",
    "spoke with",
  ],
  accommodation_log: [
    "read aloud",
    "extended time",
    "break",
    "chunked",
    "modified",
    "prompt",
    "small group",
  ],
  assessment_observation: [
    "quiz",
    "test",
    "assessment",
    "exit ticket",
    "score",
    "got",
  ],
  progress_monitoring: [
    "progress",
    "data",
    "goal",
    "trial",
    "accuracy",
    "correct",
    "baseline",
  ],
  general_observation: [],
});

function dataBoosts({ dataPoints }: NoteAnalysis): ScoreBoost[] {
  const boosts: ScoreBoost[] = [];
  const hasProgressData = dataPoints.some(
    (point) =>
      point.kind === "rate" ||
      point.kind === "trend" ||
      (point.kind === "ratio" && point.trials)
  );
  const hasScore = dataPoints.some(
    (point) =>
      point.kind === "percent" || (point.kind === "ratio" && !point.trials)
  );

  if (hasProgressData) {
    boosts.push({ key: "progress_monitoring", weight: 2, source: "data:progress" });
  } else if (hasScore) {
    boosts.push({ key: "assessment_observation", weight: 2, source: "data:score" });
  }
  if (dataPoints.some((point) => isBehaviorCount(point, 2))) {
    boosts.push({ key: "behavior_observation", weight: 1.5, source: "data:count" });
  }

  return boosts;
}

export function matchNoteType(analysis: NoteAnalysis): MatchResult {
  return matchLexicon(analysis, NOTE_TYPE_LEXICON, {
    fallbackKey: "general_observation",
    boosts: dataBoosts(analysis),
  });
}
