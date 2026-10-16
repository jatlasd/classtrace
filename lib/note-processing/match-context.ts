import { compileLexicon, matchLexicon, type Lexicon } from "./matcher-utils";
import type { MatchResult, NoteAnalysis } from "./types";

const CONTEXT_PHRASES: Lexicon = {
  review: [{ phrase: "review", notBefore: ["peer"] }, "spiral review", "mixed review", "test review", "study guide"],
  warmup: ["warmup", "warm up", "do now", "bell ringer", "morning work"],
  independent_practice: [
    "independent practice",
    "independent work",
    "practice problems",
    "seatwork",
    { phrase: "worksheet", weight: 1 },
  ],
  small_group: [
    "small group",
    "teacher table",
    "guided group",
    "intervention group",
    "strategy group",
    "reading group",
    "guided reading",
  ],
  whole_group: [
    "whole group",
    "whole class",
    "direct instruction",
    "mini lesson",
    "minilesson",
    "carpet",
  ],
  centers: ["centers", "stations", "rotation"],
  partner_work: ["partner work", "group work", "turn and talk", "partners"],
  quiz: ["quiz"],
  test: ["test", "unit test", "benchmark", "assessment"],
  exit_ticket: ["exit ticket", "exit slip"],
  classwork: ["classwork", "assignment", "class work"],
  homework: ["homework", "home work"],
  transition: [{ phrase: "transition", notAfter: ["words"] }, "hallway", "lining up"],
  lunch_recess: ["lunch", "recess", "cafeteria", "playground"],
  specials: ["specials", "gym", "music class", "art class", "library"],
};

export const CONTEXT_LEXICON = compileLexicon(CONTEXT_PHRASES, { negatable: false });

export function matchContext(analysis: NoteAnalysis): MatchResult {
  return matchLexicon(analysis, CONTEXT_LEXICON);
}
