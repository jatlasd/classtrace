import {
  compileLexicon,
  matchAllLexicon,
  type LexiconEntry,
} from "./matcher-utils";
import type { MatchResult, NoteAnalysis } from "./types";

/** "during the read aloud" names a class activity, not a support given. */
export const READ_ALOUD_SUPPORT: LexiconEntry = {
  phrase: "read aloud",
  notBefore: ["during", "of", "class", "this", "chapter", "after", "before"],
};

export const SUPPORTS_LEXICON = compileLexicon({
  prompting: [
    { phrase: "prompt", notBefore: ["writing", "journal", "essay"] },
    "prompted",
    "with prompting",
    "verbal prompt",
    "visual prompt",
    "cue",
    "cued",
  ],
  modeling: [
    "modeled",
    "modeling",
    "I showed",
    "worked example",
    "demonstrated",
    "think aloud",
    "I do we do you do",
  ],
  reteach: ["reteach", "reviewed again", "re teach"],
  visual_support: [
    "visual",
    "number line",
    "anchor chart",
    "diagram",
    "visual schedule",
    "graphic organizer",
    "picture cues",
    "multiplication chart",
    "hundreds chart",
    "word wall",
    "word bank",
    "manipulatives",
    "base ten blocks",
    "fraction bars",
    "fraction tiles",
  ],
  read_aloud: [
    READ_ALOUD_SUPPORT,
    "read directions",
    "read directions aloud",
    "read test aloud",
    "read questions aloud",
    "text to speech",
    "audiobook",
  ],
  chunking: [
    // Exact: the stem is the noun "chunk", as in "a chunk of the passage".
    { phrase: "chunked", exact: true },
    { phrase: "chunking", exact: true },
    "one at a time",
    "broke down",
    "smaller steps",
    "shortened",
    "fewer problems",
    "reduced problems",
  ],
  break_given: [
    { phrase: "break", notAfter: ["down", "apart", "into", "it"] },
    "hallway break",
    "sensory break",
    "movement break",
    "water break",
    "reset",
    "cool down",
    "calm down corner",
    "calm down area",
    "calm corner",
  ],
  small_group_support: ["small group", "teacher table"],
  one_on_one_support: ["one on one", "sat with", "individual help"],
  extended_time: ["extended time", "extra time"],
  calculator: ["calculator"],
  preferential_seating: [
    "preferential seating",
    "moved seat",
    "seated near",
    "moved closer",
  ],
  sensory_tools: ["fidget", "headphones", "wiggle seat", "weighted lap pad"],
  scribe: ["scribe", "dictated", "speech to text"],
});

export function matchSupports(analysis: NoteAnalysis): MatchResult[] {
  return matchAllLexicon(analysis, SUPPORTS_LEXICON);
}
