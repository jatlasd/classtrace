import { extractDataPoints } from "./extract-data-points";
import { normalizeNoteText, normalizeTagText } from "./normalize-note";
import { splitNoteWords } from "./quote-note";
import { tokenizeSegments } from "./tokenize-note";
import type { NoteAnalysis, ParsedNote } from "./types";

export function analyzeNote(parsed: ParsedNote): NoteAnalysis {
  const textSegments = tokenizeSegments(normalizeNoteText(parsed.cleanText));
  const tagSegments = parsed.tags.flatMap((tag) => {
    return tokenizeSegments(normalizeTagText(tag), { fromTag: true, tag });
  });
  const segments = [...textSegments, ...tagSegments];

  return {
    parsed,
    words: splitNoteWords(parsed.cleanText),
    segments,
    dataPoints: extractDataPoints(segments),
  };
}
