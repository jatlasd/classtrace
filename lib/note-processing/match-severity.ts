import { isBehaviorCount } from "./extract-data-points";
import { compileLexicon, matchLexicon } from "./matcher-utils";
import type { MatchResult, NoteAnalysis } from "./types";

const SEVERITY_LEXICON = compileLexicon({
  minor: ["reminder", "brief", "minor"],
  moderate: ["repeated", "multiple reminders", "continued", "ongoing"],
  significant: [
    "major",
    "significant",
    "unable to complete",
    "escalated",
  ],
  urgent: ["urgent", "immediate", "crisis"],
  safety_related: [
    "unsafe",
    "threat",
    "hit",
    "ran",
    "eloped",
    "self harm",
    "harm",
  ],
  follow_up_needed: ["follow up", "need to check", "monitor", "revisit"],
});

export function matchSeverity(analysis: NoteAnalysis): MatchResult {
  const repeatedRedirection = analysis.dataPoints.some((point) =>
    isBehaviorCount(point, 3)
  );
  return matchLexicon(analysis, SEVERITY_LEXICON, {
    boosts: repeatedRedirection
      ? [{ key: "moderate", weight: 2, source: "data:count" }]
      : [],
  });
}
