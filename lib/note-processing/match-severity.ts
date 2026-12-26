import { PHYSICAL_HIT } from "./match-behavior";
import { isBehaviorCount } from "./extract-data-points";
import { compileLexicon, matchLexicon } from "./matcher-utils";
import { describeDataPoint } from "./quote-note";
import type { MatchResult, NoteAnalysis } from "./types";

export const SEVERITY_LEXICON = compileLexicon({
  minor: [
    { phrase: "reminder", weight: 1 },
    "brief",
    "minor",
    "one reminder",
    "quickly redirected",
  ],
  moderate: [
    "repeated",
    "repeatedly",
    "multiple reminders",
    "continued",
    "ongoing",
    "several times",
    "many times",
  ],
  significant: [
    "major",
    "significant",
    "unable to complete",
    "escalated",
    "sent to office",
    "office referral",
    "removed from class",
    "left room",
  ],
  urgent: ["urgent", "immediate", "immediately", "crisis", "emergency"],
  safety_related: [
    "unsafe",
    "threat",
    "threatened",
    PHYSICAL_HIT,
    "kicked",
    "eloped",
    "ran out of room",
    "self harm",
    "harm",
    "weapon",
    "injured",
  ],
  follow_up_needed: [
    "follow up",
    "need to check",
    "monitor",
    "revisit",
    "check back",
    "keep an eye on",
  ],
});

export function matchSeverity(analysis: NoteAnalysis): MatchResult {
  const repeatedRedirection = analysis.dataPoints.find((point) =>
    isBehaviorCount(point, 3)
  );
  return matchLexicon(analysis, SEVERITY_LEXICON, {
    boosts: repeatedRedirection
      ? [
          {
            key: "moderate",
            weight: 2,
            source: describeDataPoint(repeatedRedirection),
          },
        ]
      : [],
  });
}
