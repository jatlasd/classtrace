import { scorePercentages } from "./extract-data-points";
import { compileLexicon, matchLexicon } from "./matcher-utils";
import { describeDataPoint } from "./quote-note";
import type { MatchResult, NoteAnalysis } from "./types";

const PERSISTING = ["still"];

export const PERFORMANCE_LEXICON = compileLexicon({
  struggling: [
    "struggling",
    "difficulty",
    "hard time",
    "confused",
    "confusion",
    "not getting",
    "not get it",
    "still stuck",
    { phrase: "stuck", weight: 1 },
    "not understand",
    "needs more practice",
    "worse than",
    { phrase: "behind", weight: 1 },
    "unorganized",
    "disorganized",
    "not organized",
    "sloppy",
    "messy",
    { phrase: "mess", weight: 1 },
    { phrase: "weak", weight: 1, notAfter: ["excuse"] },
    "needs work",
    "needs improvement",
    "below grade level",
    "not there yet",
  ],
  improving: [
    "improving",
    "getting better",
    "more accurate",
    "needed less help",
    "making progress",
    { phrase: "increased", weight: 1 },
    // Change over time, unless a problem persists: "fewer stops, still skipping".
    { phrase: "better than", notNear: PERSISTING },
    { phrase: "finally", weight: 1, notNear: PERSISTING },
    { phrase: "now able to", notNear: PERSISTING },
    { phrase: "can now", notNear: PERSISTING },
    { phrase: "no longer needs", notNear: PERSISTING },
    "no longer struggling",
    { phrase: "fewer errors", notNear: PERSISTING },
    { phrase: "fewer mistakes", notNear: PERSISTING },
    { phrase: "fewer stops", notNear: PERSISTING },
    { phrase: "fewer reminders", notNear: PERSISTING },
    { phrase: "fewer prompts", notNear: PERSISTING },
    { phrase: "less help", notNear: PERSISTING },
    { phrase: "less prompting", notNear: PERSISTING },
    { phrase: "less support", notNear: PERSISTING },
    "improvement",
    "getting the hang of",
  ],
  independent: [
    "independent",
    "independently",
    "on their own",
    "by themselves",
    "by himself",
    "by herself",
    "without help",
    "without support",
    "without prompting",
    "no prompting",
    "no help",
  ],
  needed_support: [
    { phrase: "needed help", whenNegated: "independent" },
    { phrase: "needed support", whenNegated: "independent" },
    { phrase: "needed prompting", whenNegated: "independent" },
    { phrase: "needed assistance", whenNegated: "independent" },
    "with support",
    "with help",
    "with prompting",
    "with prompts",
    "with assistance",
    "after modeling",
    "teacher support",
  ],
  incorrect: [
    "incorrect",
    "wrong",
    {
      phrase: "missed",
      weight: 1,
      notAfter: [
        "bus",
        "school",
        "class",
        "day",
        "lunch",
        "recess",
        "instruction",
        "quiz",
        "test",
        "work",
      ],
    },
    "error",
    "mistake",
  ],
  correct: [
    { phrase: "correct", notAfter: ["per minute"] },
    "accurate",
    "got it right",
    "mastered",
    "mastery",
    "all correct",
  ],
  incomplete: [
    "incomplete",
    "did not finish",
    "not finished",
    "did not complete",
    "unfinished",
    "only completed",
    "partially completed",
    "half done",
    "ran out of time",
    "time was up",
    "time ran out",
    "did not get to",
    "needs to finish",
    "unable to finish",
    "not able to finish",
    "only got through",
    { phrase: "to finish", weight: 0.5 },
    { phrase: "got through", weight: 0.5, notAfter: ["all", "everything", "entire", "whole"] },
  ],
  refused_or_avoided: [
    "refused",
    "refuse",
    "would not start",
    "would not try",
    "would not attempt",
    "avoided",
    "put head down",
    "shut down",
    "gave up",
  ],
});

const HIGH_SCORE_PERCENT = 90;
const LOW_SCORE_PERCENT = 40;

/** Scores only suggest performance when no wording does, and never above medium. */
function performanceFromData({ dataPoints }: NoteAnalysis): MatchResult | undefined {
  const trend = dataPoints.find((point) => point.kind === "trend");
  if (trend?.kind === "trend" && trend.to > trend.from) {
    return {
      value: "improving",
      confidence: "medium",
      sources: [describeDataPoint(trend)],
    };
  }

  const latest = dataPoints
    .filter((point) => scorePercentages([point]).length > 0)
    .at(-1);
  if (!latest) return undefined;
  const [percentage] = scorePercentages([latest]);
  const sources = [describeDataPoint(latest)];

  if (percentage >= HIGH_SCORE_PERCENT) {
    return { value: "correct", confidence: "medium", sources };
  }
  if (percentage <= LOW_SCORE_PERCENT) {
    return { value: "struggling", confidence: "medium", sources };
  }
  return undefined;
}

/** "correct" and "incorrect" usually name the metric; the numbers decide. */
const METRIC_WORD_RESULTS = new Set(["correct", "incorrect"]);

export function matchPerformance(analysis: NoteAnalysis): MatchResult {
  const result = matchLexicon(analysis, PERFORMANCE_LEXICON);
  const fromData = performanceFromData(analysis);
  if (result.value === "unclear" || METRIC_WORD_RESULTS.has(result.value)) {
    return fromData ?? result;
  }
  return result;
}

/**
 * A support the teacher gave is evidence the student needed it, when the
 * note says nothing more specific about how the work went.
 */
export function inferPerformanceFromSupports(
  performance: MatchResult,
  supports: MatchResult[]
): MatchResult {
  if (performance.value !== "unclear" || supports.length === 0) {
    return performance;
  }
  return {
    value: "needed_support",
    confidence: "low",
    sources: supports.flatMap((support) => support.sources),
  };
}
