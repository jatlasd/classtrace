import { compileLexicon, matchLexicon } from "./matcher-utils";
import { READ_ALOUD_SUPPORT } from "./match-supports";
import { describeDataPoint } from "./quote-note";
import type { MatchResult, NoteAnalysis } from "./types";

export const EVIDENCE_QUALITY_LEXICON = compileLexicon({
  low_detail: [
    "struggling",
    "bad day",
    "good day",
    "great day",
    "rough day",
    "did well",
    "difficulty",
  ],
  specific_observation: ["because", "when", "after", "during", "while", "before"],
  contains_support: [
    "prompt",
    "modeled",
    "support",
    "reteach",
    "break",
    READ_ALOUD_SUPPORT,
  ],
  contains_outcome: [
    "finished",
    "completed",
    "returned",
    "improved",
    "correct",
    "turned in",
    "solved",
  ],
  contains_data_point: [
    { phrase: "score", weight: 1 },
    { phrase: "accuracy", weight: 1 },
  ],
  needs_more_detail: [],
});

export function matchEvidenceQuality(analysis: NoteAnalysis): MatchResult {
  return matchLexicon(analysis, EVIDENCE_QUALITY_LEXICON, {
    fallbackKey: "needs_more_detail",
    boosts: analysis.dataPoints.map((point) => ({
      key: "contains_data_point",
      weight: 3,
      source: describeDataPoint(point),
    })),
  });
}
