import { scorePercentages } from "./extract-data-points";
import { compileLexicon, matchLexicon } from "./matcher-utils";
import type { MatchResult, NoteAnalysis } from "./types";

const PERFORMANCE_LEXICON = compileLexicon({
  struggling: [
    "struggling",
    "difficulty",
    "hard time",
    "confused",
    "not getting it",
    "still stuck",
  ],
  improving: [
    "improving",
    "getting better",
    "more accurate",
    "needed less help",
  ],
  independent: [
    "independent",
    "independently",
    "on their own",
    "without help",
    "no prompting",
  ],
  needed_support: [
    "needed help",
    "with support",
    "with prompting",
    "after modeling",
    "teacher support",
  ],
  incorrect: ["incorrect", "wrong", "missed", "error", "mistake"],
  correct: ["correct", "accurate", "got it right", "mastered"],
  incomplete: [
    "incomplete",
    "did not finish",
    "unfinished",
    "only completed",
  ],
  refused_or_avoided: [
    "refused",
    "wouldn't start",
    "avoided",
    "put head down",
    "shut down",
  ],
});

const HIGH_SCORE_PERCENT = 90;
const LOW_SCORE_PERCENT = 40;

/** Scores only suggest performance when no wording does, and never above medium. */
function performanceFromData({ dataPoints }: NoteAnalysis): MatchResult | undefined {
  const trend = dataPoints.find((point) => point.kind === "trend");
  if (trend?.kind === "trend" && trend.to > trend.from) {
    return { value: "improving", confidence: "medium", sources: ["data:trend"] };
  }

  const percentages = scorePercentages(dataPoints);
  if (percentages.length === 0) return undefined;
  const latest = percentages[percentages.length - 1];

  if (latest >= HIGH_SCORE_PERCENT) {
    return { value: "correct", confidence: "medium", sources: ["data:score"] };
  }
  if (latest <= LOW_SCORE_PERCENT) {
    return { value: "struggling", confidence: "medium", sources: ["data:score"] };
  }
  return undefined;
}

export function matchPerformance(analysis: NoteAnalysis): MatchResult {
  const result = matchLexicon(analysis, PERFORMANCE_LEXICON);
  if (result.value !== "unclear") return result;
  return performanceFromData(analysis) ?? result;
}
