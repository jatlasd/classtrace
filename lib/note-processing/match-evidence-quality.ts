import { compileLexicon, matchLexicon } from "./matcher-utils";
import type { MatchResult, NoteAnalysis } from "./types";

const EVIDENCE_QUALITY_LEXICON = compileLexicon({
  low_detail: ["struggling", "bad day", "did well", "difficulty"],
  specific_observation: ["because", "when", "after", "during"],
  contains_support: [
    "prompt",
    "modeled",
    "support",
    "reteach",
    "break",
    "read aloud",
  ],
  contains_outcome: [
    "finished",
    "completed",
    "returned",
    "improved",
    "correct",
  ],
  contains_data_point: ["out of", "correct", "score", "accuracy"],
  needs_more_detail: [],
});

export function matchEvidenceQuality(analysis: NoteAnalysis): MatchResult {
  return matchLexicon(analysis, EVIDENCE_QUALITY_LEXICON, {
    fallbackKey: "needs_more_detail",
    boosts: analysis.dataPoints.map((point) => ({
      key: "contains_data_point",
      weight: 3,
      source: `data:${point.kind}`,
    })),
  });
}
