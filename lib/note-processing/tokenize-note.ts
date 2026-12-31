export type NoteToken = {
  text: string;
  stem: string;
  value?: number;
};

export type NoteSegment = {
  tokens: NoteToken[];
  fromTag: boolean;
  tag?: string;
};

const TOKEN_PATTERN = /\d+(?:\.\d+)?|[a-z]+|[/%→]|[.!?;:,\n]/g;
const CLAUSE_BREAK_PATTERN = /^[.!?;:,\n]$/;
const CLAUSE_CONNECTORS = new Set([
  "but",
  "however",
  "although",
  "though",
  "yet",
  "then",
]);

/** "Did not" at the end of a line can only be finished by the next one. */
const UNFINISHED_ENDINGS = new Set(["not", "never", "without"]);

/** Skipped while matching so "took a break" and "put his head down" match. */
const SKIPPED_WORDS = new Set([
  "a",
  "an",
  "the",
  "his",
  "her",
  "their",
  "them",
  "its",
  "my",
  "your",
  "our",
]);

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
};

/** Irregular forms map to a base word that is then stemmed normally. */
const IRREGULAR_FORMS: Record<string, string> = {
  broke: "break",
  broken: "break",
  wrote: "write",
  written: "write",
  forgot: "forget",
  forgotten: "forget",
  began: "begin",
  begun: "begin",
  understood: "understand",
  taught: "teach",
  retaught: "reteach",
  spoke: "speak",
  spoken: "speak",
  took: "take",
  taken: "take",
  gave: "give",
  given: "give",
  threw: "throw",
  thrown: "throw",
  felt: "feel",
  kept: "keep",
  made: "make",
  quizzes: "quiz",
  agreed: "agree",
  children: "child",
};

/** Words whose endings look like suffixes but are not. */
const PROTECTED_WORDS = new Set([
  "always",
  "analysis",
  "bus",
  "class",
  "ela",
  "focus",
  "here",
  "iep",
  "less",
  "minus",
  "news",
  "one",
  "plus",
  "process",
  "progress",
  "sel",
  "this",
  "was",
  "wpm",
]);

const UNDOUBLED_CONSONANTS = /([b-dghj-kmnp-rtv-y])\1$/;

function stripPluralSuffix(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.length > 4 && /(?:s|x|z|ch|sh)es$/.test(word)) {
    return word.slice(0, -2);
  }
  if (word.length > 3 && word.endsWith("s") && !/(?:ss|us|is)$/.test(word)) {
    return word.slice(0, -1);
  }
  return word;
}

function stripVerbSuffix(word: string): string {
  if (word.length > 4 && word.endsWith("ied")) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.endsWith("ing") && word.length - 3 >= 2) {
    return word.slice(0, -3);
  }
  if (word.endsWith("ed") && !word.endsWith("eed") && word.length - 2 >= 2) {
    return word.slice(0, -2);
  }
  if (word.endsWith("ly") && word.length - 2 >= 5) {
    return word.slice(0, -2);
  }
  return word;
}

/**
 * A deliberately small suffix stripper. Lexicon phrases and note text pass
 * through the same function, so "struggled", "struggles", and "struggling"
 * compare equal without a dictionary of every inflection.
 */
export function lightStem(word: string): string {
  if (word.length < 3 || PROTECTED_WORDS.has(word) || /^\d/.test(word)) {
    return word;
  }

  let stem = IRREGULAR_FORMS[word] ?? word;
  stem = stripVerbSuffix(stripPluralSuffix(stem));

  if (stem.length >= 3 && stem.endsWith("e")) {
    stem = stem.slice(0, -1);
  }

  return stem.replace(UNDOUBLED_CONSONANTS, "$1");
}

function toToken(text: string): NoteToken {
  const numeric = /^\d/.test(text) ? Number(text) : NUMBER_WORDS[text];
  return numeric === undefined || Number.isNaN(numeric)
    ? { text, stem: lightStem(text) }
    : { text, stem: lightStem(text), value: numeric };
}

/**
 * Splits normalized text into clauses. Phrases and negation never cross a
 * clause, so "not disruptive at first, but loud later" keeps "loud".
 */
export function tokenizeSegments(
  normalized: string,
  source: { fromTag: boolean; tag?: string } = { fromTag: false }
): NoteSegment[] {
  const segments: NoteSegment[] = [];
  let current: NoteToken[] = [];

  const flush = () => {
    if (current.length > 0) {
      segments.push({ tokens: current, ...source });
    }
    current = [];
  };

  for (const text of normalized.match(TOKEN_PATTERN) ?? []) {
    const previous = current.at(-1)?.text;
    if (text === "\n" && previous && UNFINISHED_ENDINGS.has(previous)) continue;
    if (CLAUSE_BREAK_PATTERN.test(text) || CLAUSE_CONNECTORS.has(text)) {
      flush();
      continue;
    }
    if (SKIPPED_WORDS.has(text)) continue;
    current.push(toToken(text));
  }

  flush();
  return segments;
}
