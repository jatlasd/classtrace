import { compileLexicon, matchLexicon } from "./matcher-utils";
import type { MatchResult, NoteAnalysis } from "./types";

const CONTEXT_LEXICON = compileLexicon({
  review: ["review", "spiral review", "mixed review"],
  warmup: ["warmup", "warm-up", "do now", "bell ringer"],
  independent_practice: [
    "independent practice",
    "on their own",
    "practice problems",
  ],
  small_group: ["small group", "teacher table", "guided group"],
  whole_group: ["whole group", "lesson", "direct instruction"],
  quiz: ["quiz"],
  test: ["test"],
  exit_ticket: ["exit ticket"],
  classwork: ["classwork", "assignment"],
  homework: ["homework"],
});

export function matchContext(analysis: NoteAnalysis): MatchResult {
  return matchLexicon(analysis, CONTEXT_LEXICON);
}
