import { normalizeNoteText } from "./normalize-note";
import { quoteTeacherWords } from "./quote-note";
import { tokenizeSegments, type NoteToken } from "./tokenize-note";
import type {
  Confidence,
  MatchResult,
  MatchSource,
  NoteAnalysis,
} from "./types";

/**
 * A phrase, or a phrase with guards for words that are ambiguous on their own.
 * Context lists (`notBefore`, `notAfter`, `near`, `notNear`) hold phrases.
 */
export type LexiconEntry =
  | string
  | {
      phrase: string;
      weight?: number;
      /** Compare surface words instead of stems ("borrowing" ≠ "borrowed"). */
      exact?: boolean;
      /** Reject when one of these ends just before the phrase. */
      notBefore?: string[];
      /** Reject when one of these starts just after the phrase. */
      notAfter?: string[];
      /** Require one of these anywhere in the note. */
      near?: string[];
      /** Reject when one of these appears anywhere in the note. */
      notNear?: string[];
      /** Credit this key instead when the phrase is negated. */
      whenNegated?: string;
    };

export type Lexicon = Record<string, LexiconEntry[]>;

type CompiledEntry = {
  key: string;
  phrase: string;
  match: string[];
  exact: boolean;
  weight: number;
  notBefore: string[][];
  notAfter: string[][];
  near: string[][];
  notNear: string[][];
  whenNegated?: string;
};

export type CompiledLexicon = {
  keys: string[];
  negatable: boolean;
  entries: CompiledEntry[];
  entriesByFirstWord: Map<string, CompiledEntry[]>;
};

export type KeyScore = {
  key: string;
  score: number;
  sources: MatchSource[];
  longestPhrase: number;
  hasTagHit: boolean;
};

export type ScoreBoost = { key: string; weight: number; source: MatchSource };

type Occurrence = {
  entry: CompiledEntry;
  segmentIndex: number;
  start: number;
  end: number;
};

const TAG_BONUS = 3;
const NEGATION_REACH = 4;
const NEGATION_CUES = new Set([
  "hardly",
  "neither",
  "never",
  "no",
  "none",
  "nor",
  "not",
  "nothing",
  "without",
  "zero",
]);
/** Negation describes the observation, not the setting it happened in. */
const NEGATION_BOUNDARIES = new Set([
  "about",
  "after",
  "and",
  "at",
  "before",
  "during",
  "for",
  "in",
  "on",
  "while",
]);
const NEGATION_PAIRS = new Map([
  ["instead", "of"],
  ["rather", "than"],
]);

function phraseStems(phrase: string): string[] {
  return tokenizeSegments(normalizeNoteText(phrase)).flatMap((segment) =>
    segment.tokens.map((token) => token.stem)
  );
}

function phraseWords(phrase: string): string[] {
  return tokenizeSegments(normalizeNoteText(phrase)).flatMap((segment) =>
    segment.tokens.map((token) => token.text)
  );
}

function defaultWeight(wordCount: number): number {
  return wordCount === 1 ? 1.5 : Math.min(1 + 0.75 * wordCount, 4);
}

function lookupKey(exact: boolean, word: string): string {
  return `${exact ? "t" : "s"}:${word}`;
}

/**
 * `negatable: false` is for subject, skill, and setting lexicons: "did not
 * finish the math quiz" is still about math and still a quiz.
 */
export function compileLexicon(
  lexicon: Lexicon,
  options: { negatable?: boolean } = {}
): CompiledLexicon {
  const entries: CompiledEntry[] = [];
  const entriesByFirstWord = new Map<string, CompiledEntry[]>();

  for (const [key, rawEntries] of Object.entries(lexicon)) {
    const seen = new Set<string>();

    for (const rawEntry of rawEntries) {
      const options = typeof rawEntry === "string" ? { phrase: rawEntry } : rawEntry;
      const exact = options.exact ?? false;
      const match = exact ? phraseWords(options.phrase) : phraseStems(options.phrase);
      const identity = `${exact}:${match.join(" ")}`;
      if (match.length === 0 || seen.has(identity)) continue;
      seen.add(identity);

      const entry: CompiledEntry = {
        key,
        phrase: options.phrase,
        match,
        exact,
        weight: options.weight ?? defaultWeight(match.length),
        notBefore: (options.notBefore ?? []).map(phraseStems),
        notAfter: (options.notAfter ?? []).map(phraseStems),
        near: (options.near ?? []).map(phraseStems),
        notNear: (options.notNear ?? []).map(phraseStems),
        whenNegated: options.whenNegated,
      };
      entries.push(entry);

      const lookup = lookupKey(exact, match[0]);
      entriesByFirstWord.set(lookup, [
        ...(entriesByFirstWord.get(lookup) ?? []),
        entry,
      ]);
    }
  }

  return {
    keys: Object.keys(lexicon),
    negatable: options.negatable ?? true,
    entries,
    entriesByFirstWord,
  };
}

function matchesAt(
  tokens: NoteToken[],
  start: number,
  words: string[],
  exact = false
): boolean {
  if (start < 0 || start + words.length > tokens.length) return false;
  return words.every((word, offset) => {
    const token = tokens[start + offset];
    return (exact ? token.text : token.stem) === word;
  });
}

function containsPhrase(analysis: NoteAnalysis, stems: string[]): boolean {
  return analysis.segments.some(({ tokens }) =>
    tokens.some((_token, index) => matchesAt(tokens, index, stems))
  );
}

function passesGuards(
  analysis: NoteAnalysis,
  occurrence: Occurrence
): boolean {
  const { entry, start, end } = occurrence;
  const { tokens } = analysis.segments[occurrence.segmentIndex];

  const blockedBefore = entry.notBefore.some((stems) =>
    [start - stems.length, start - stems.length - 1].some((position) =>
      matchesAt(tokens, position, stems)
    )
  );
  const blockedAfter = entry.notAfter.some(
    (stems) => matchesAt(tokens, end, stems) || matchesAt(tokens, end + 1, stems)
  );
  const missingNear =
    entry.near.length > 0 &&
    !entry.near.some((stems) => containsPhrase(analysis, stems));
  const blockedNear = entry.notNear.some((stems) =>
    containsPhrase(analysis, stems)
  );

  return !blockedBefore && !blockedAfter && !missingNear && !blockedNear;
}

/**
 * A cue negates a phrase starting within a few words after it, inside the
 * same clause. "and" and prepositions end the scope, so "not loud and
 * refused" keeps "refused" and "didn't need help on the quiz" keeps "quiz".
 * Returns where the cue sits, so the phrase can be quoted along with it.
 */
function findNegationCue(
  tokens: NoteToken[],
  start: number
): number | undefined {
  for (let index = start - 1; index >= Math.max(0, start - NEGATION_REACH); index -= 1) {
    const word = tokens[index].text;
    if (NEGATION_BOUNDARIES.has(word)) return undefined;
    if (NEGATION_CUES.has(word)) {
      return word === "not" && tokens[index + 1]?.text === "only"
        ? undefined
        : index;
    }
    const pairedWord = NEGATION_PAIRS.get(word);
    if (pairedWord && index + 1 < start && tokens[index + 1].text === pairedWord) {
      return index;
    }
  }
  return undefined;
}

function addSource(sources: MatchSource[], source: MatchSource): void {
  if (!sources.some((existing) => existing.text === source.text)) {
    sources.push(source);
  }
}

function findOccurrences(
  analysis: NoteAnalysis,
  lexicon: CompiledLexicon
): Occurrence[] {
  const occurrences: Occurrence[] = [];

  analysis.segments.forEach(({ tokens }, segmentIndex) => {
    tokens.forEach((token, start) => {
      const candidates = [
        ...(lexicon.entriesByFirstWord.get(lookupKey(false, token.stem)) ?? []),
        ...(lexicon.entriesByFirstWord.get(lookupKey(true, token.text)) ?? []),
      ];
      for (const entry of candidates) {
        if (!matchesAt(tokens, start, entry.match, entry.exact)) continue;
        const occurrence = {
          entry,
          segmentIndex,
          start,
          end: start + entry.match.length,
        };
        if (passesGuards(analysis, occurrence)) occurrences.push(occurrence);
      }
    });
  });

  // The longest phrase wins: "peer review" is not also "peer".
  return occurrences.filter(
    (occurrence) =>
      !occurrences.some(
        (other) =>
          other !== occurrence &&
          other.segmentIndex === occurrence.segmentIndex &&
          other.start <= occurrence.start &&
          other.end >= occurrence.end &&
          other.end - other.start > occurrence.end - occurrence.start
      )
  );
}

export function scoreLexicon(
  analysis: NoteAnalysis,
  lexicon: CompiledLexicon,
  boosts: ScoreBoost[] = []
): KeyScore[] {
  const scores = new Map<string, KeyScore>(
    lexicon.keys.map((key) => [
      key,
      { key, score: 0, sources: [], longestPhrase: 0, hasTagHit: false },
    ])
  );
  const credited = new Map<
    string,
    { entry: CompiledEntry; tag?: string; wording: string[] }
  >();

  for (const occurrence of findOccurrences(analysis, lexicon)) {
    const segment = analysis.segments[occurrence.segmentIndex];
    const negationCue = lexicon.negatable
      ? findNegationCue(segment.tokens, occurrence.start)
      : undefined;
    const key =
      negationCue === undefined
        ? occurrence.entry.key
        : occurrence.entry.whenNegated;
    if (!key || !scores.has(key)) continue;

    const creditId = `${key}\u0000${occurrence.entry.phrase}`;
    const existing = credited.get(creditId);
    credited.set(creditId, {
      entry: occurrence.entry,
      tag: existing?.tag ?? (segment.fromTag ? segment.tag : undefined),
      wording:
        existing?.wording ??
        segment.tokens
          .slice(negationCue ?? occurrence.start, occurrence.end)
          .map((token) => token.text),
    });
  }

  for (const [creditId, { entry, tag, wording }] of credited) {
    const score = scores.get(creditId.split("\u0000")[0]);
    if (!score) continue;

    score.score += entry.weight + (tag ? TAG_BONUS : 0);
    score.longestPhrase = Math.max(score.longestPhrase, entry.match.length);
    score.hasTagHit ||= tag !== undefined;
    addSource(
      score.sources,
      tag
        ? { kind: "tag", text: `#${tag}` }
        : quoteTeacherWords(analysis.words, wording)
    );
  }

  for (const boost of boosts) {
    const score = scores.get(boost.key);
    if (!score) continue;
    score.score += boost.weight;
    addSource(score.sources, boost.source);
  }

  return [...scores.values()];
}

function compareScores(keys: string[]) {
  return (a: KeyScore, b: KeyScore): number => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.longestPhrase !== a.longestPhrase) {
      return b.longestPhrase - a.longestPhrase;
    }
    return keys.indexOf(a.key) - keys.indexOf(b.key);
  };
}

/** Confidence comes from how clearly the winner beats the runner-up. */
function marginConfidence(winner: KeyScore, runnerUp?: KeyScore): Confidence {
  const margin = winner.score - (runnerUp?.score ?? 0);
  if (margin >= 3 || (winner.hasTagHit && margin >= 1)) return "high";
  if (margin >= 1) return "medium";
  return "low";
}

function absoluteConfidence(score: KeyScore): Confidence {
  if (score.score >= 3) return "high";
  if (score.score >= 1.5) return "medium";
  return "low";
}

export function unclearResult(): MatchResult {
  return { value: "unclear", confidence: "low", sources: [] };
}

export function notApplicableResult(): MatchResult {
  return { value: "not_applicable", confidence: "high", sources: [] };
}

export function bestMatch(
  scores: KeyScore[],
  keys: string[],
  fallbackKey?: string
): MatchResult {
  const ranked = scores.filter((s) => s.score > 0).sort(compareScores(keys));
  const [winner, runnerUp] = ranked;

  // Weak cues (weight < 1) can support a winner but never decide alone.
  if (winner && winner.score >= 1) {
    return {
      value: winner.key,
      confidence: marginConfidence(winner, runnerUp),
      sources: winner.sources,
    };
  }

  if (fallbackKey) {
    return { value: fallbackKey, confidence: "low", sources: [] };
  }

  return unclearResult();
}

export function matchLexicon(
  analysis: NoteAnalysis,
  lexicon: CompiledLexicon,
  options: { fallbackKey?: string; boosts?: ScoreBoost[] } = {}
): MatchResult {
  return bestMatch(
    scoreLexicon(analysis, lexicon, options.boosts),
    lexicon.keys,
    options.fallbackKey
  );
}

/** Multi-value fields list every key with at least one full-strength cue. */
export function matchAllLexicon(
  analysis: NoteAnalysis,
  lexicon: CompiledLexicon,
  boosts: ScoreBoost[] = []
): MatchResult[] {
  return scoreLexicon(analysis, lexicon, boosts)
    .filter((s) => s.score >= 1)
    .sort(compareScores(lexicon.keys))
    .map((s) => ({
      value: s.key,
      confidence: absoluteConfidence(s),
      sources: s.sources,
    }));
}
