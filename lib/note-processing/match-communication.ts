import { compileLexicon, matchLexicon } from "./matcher-utils";
import type { MatchResult, NoteAnalysis } from "./types";

const COMMUNICATION_LEXICON = compileLexicon({
  parent_contact: [
    "called home",
    "emailed parent",
    "emailed mom",
    "emailed dad",
    "spoke with parent",
    "guardian",
  ],
  admin_contact: ["admin", "principal", "office", "sent to office"],
  case_manager_contact: [
    "case manager",
    "sped",
    "special ed",
    "IEP team",
  ],
  team_discussion: [
    "team discussed",
    "talked with team",
    "grade level team",
  ],
  meeting_note: ["meeting", "conference", "IEP meeting", "parent meeting"],
});

export function matchCommunication(analysis: NoteAnalysis): MatchResult {
  return matchLexicon(analysis, COMMUNICATION_LEXICON);
}
