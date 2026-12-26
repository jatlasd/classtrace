import { normalizeNoteText } from "./normalize-note";
import { tokenizeSegments } from "./tokenize-note";
import type { DataPoint, MatchSource, NoteWord } from "./types";

function readTokens(text: string): string[][] {
  return tokenizeSegments(normalizeNoteText(text)).map((segment) =>
    segment.tokens.map((token) => token.text)
  );
}

export function splitNoteWords(cleanText: string): NoteWord[] {
  return cleanText
    .split(/\s+/)
    .filter(Boolean)
    .map((text) => ({ text, tokens: readTokens(text).flat() }));
}

function containsRun(tokens: string[], wanted: string[]): boolean {
  return tokens.some((_token, start) =>
    wanted.every((word, offset) => tokens[start + offset] === word)
  );
}

function trimPunctuation(text: string): string {
  return text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, "");
}

/**
 * Matching runs on normalized text, so "didn't need help" is read as "did not
 * need help". This finds the shortest run of the teacher's own words that
 * reads as the matched tokens, so an explanation never quotes rewritten text.
 */
export function quoteTeacherWords(
  words: NoteWord[],
  wanted: string[]
): MatchSource {
  const likelyStarts = words.flatMap((word, index) =>
    word.tokens.includes(wanted[0]) ? [index] : []
  );
  // Shorthand such as "sm grp" only expands once its words are read together.
  const starts =
    likelyStarts.length > 0 ? likelyStarts : words.map((_word, index) => index);
  const longestRun = wanted.length * 2 + 2;

  for (let length = 1; length <= longestRun; length += 1) {
    for (const start of starts) {
      if (start + length > words.length) continue;
      const text = words
        .slice(start, start + length)
        .map((word) => word.text)
        .join(" ");
      if (readTokens(text).some((tokens) => containsRun(tokens, wanted))) {
        return { kind: "words", text: trimPunctuation(text) };
      }
    }
  }

  return { kind: "words", text: wanted.join(" ") };
}

/** States a number the way ClassTrace read it: "missed 2/10" is 8 of 10. */
export function describeDataPoint(point: DataPoint): MatchSource {
  const text = (() => {
    switch (point.kind) {
      case "ratio":
        return `${point.correct} of ${point.total} correct`;
      case "percent":
        return `${point.value}%`;
      case "rate":
        return `${point.value} per minute`;
      case "duration":
        return `${point.value} minutes`;
      case "trend":
        return `${Math.round(point.from)} to ${Math.round(point.to)}`;
      case "count":
        return `${point.value ?? "several"} ${point.unit}${point.value === 1 ? "" : "s"}`;
    }
  })();
  return { kind: "number", text };
}
