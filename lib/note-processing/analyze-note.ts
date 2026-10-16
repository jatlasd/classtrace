import { extractDataPoints } from "./extract-data-points";
import { normalizeNoteText, normalizeTagText } from "./normalize-note";
import { tokenizeSegments } from "./tokenize-note";
import type { NoteAnalysis, ParsedNote } from "./types";

export function analyzeNote(parsed: ParsedNote): NoteAnalysis {
  const textSegments = tokenizeSegments(normalizeNoteText(parsed.cleanText));
  const tagSegments = parsed.tags.flatMap((tag) => {
    const normalizedTag = normalizeTagText(tag);
    return tokenizeSegments(normalizedTag, {
      fromTag: true,
      tag: normalizedTag,
    });
  });
  const segments = [...textSegments, ...tagSegments];

  return {
    parsed,
    segments,
    dataPoints: extractDataPoints(segments),
  };
}
