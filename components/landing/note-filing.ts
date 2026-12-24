import { buildNoteDraft } from "@/lib/note-processing/build-note-draft";
import { draftToDisplay } from "@/lib/note-processing/draft-to-display";
import { normalizeNoteText } from "@/lib/note-processing/normalize-note";
import { tokenizeSegments } from "@/lib/note-processing/tokenize-note";
import type { MatchResult } from "@/lib/note-processing/types";
import {
  resolveCaptureStudents,
  type CaptureRosterStudent,
  type CaptureStudentResolution,
} from "@/lib/students/resolve-capture-students";

const SAMPLE_ROSTER: CaptureRosterStudent[] = [
  ["6th Grade Math Support", ["Jeremy", "Stacy", "Nina", "Caleb", "Owen"]],
  ["7th Grade ELA Support", ["Jeff", "Mary", "Tessa", "Jonah", "Iris"]],
  ["8th Grade Study Skills", ["Rowan", "Eli", "Lena", "Miles"]],
].flatMap(([classGroupName, names]) =>
  (names as string[]).map((displayName) => ({
    id: displayName.toLowerCase(),
    displayName,
    mentionHandle: displayName.toLowerCase(),
    classGroupName: classGroupName as string,
  })),
);

export type FoundWords = {
  /** The visitor's own words, as typed. */
  words: string;
  filed: { field: string; value: string }[];
};

export type FiledNote = {
  student: CaptureStudentResolution;
  evidenceType: string;
  found: FoundWords[];
  tags: string[];
  /** What would be saved: the note without the @mention. */
  evidenceNote: string;
};

function stems(text: string) {
  return tokenizeSegments(normalizeNoteText(text))
    .flatMap(({ tokens }) => tokens.map(({ stem }) => stem))
    .join(" ");
}

const NUMBER_PATTERNS: Record<string, RegExp> = {
  score: /\d+\s*(?:\/|out of|of)\s*\d+/i,
  percent: /\d+\s*(?:%|percent)/i,
  rate: /\d+\s*(?:wpm|words per minute)/i,
};

/** Finds the words in the note that a parser source came from. */
export function findSourceWords(note: string, source: string): string | null {
  const [kind, ...rest] = source.split(":");
  const phrase = rest.join(":");
  if (kind === "data") return note.match(NUMBER_PATTERNS[phrase] ?? /\d+/)?.[0] ?? null;
  if (kind === "tag") {
    return (
      (note.match(/#[a-zA-Z0-9_-]+/g) ?? []).find((tag) => stems(tag.slice(1).replace(/_/g, " ")) === stems(phrase)) ??
      null
    );
  }
  const target = stems(phrase);
  const words = [...note.matchAll(/\S+/g)].filter(([word]) => !/^[@#]/.test(word));
  for (let length = 1; length <= 6; length++) {
    for (let start = 0; start + length <= words.length; start++) {
      const first = words[start];
      const last = words[start + length - 1];
      const text = note.slice(first.index, last.index + last[0].length);
      if (stems(text) === target) return text.replace(/^[^\w]+|[^\w]+$/g, "");
    }
  }
  return null;
}

/** Runs ClassTrace's own rules on a note and keeps the words behind each one. */
export function fileNote(note: string): FiledNote {
  const draft = buildNoteDraft(note);
  const display = draftToDisplay(draft, SAMPLE_ROSTER);
  const found = new Map<string, FoundWords>();

  function credit(field: string, value: string | undefined, match: MatchResult) {
    if (!value) return;
    for (const source of match.sources) {
      const words = findSourceWords(note, source);
      if (!words) continue;
      const row = found.get(words.toLowerCase()) ?? { words, filed: [] };
      if (!row.filed.some((known) => known.field === field && known.value === value)) {
        row.filed.push({ field, value });
      }
      found.set(words.toLowerCase(), row);
    }
  }

  const readable = (value: string) => value.replace(/_/g, " ");
  const topicMatch = display.topic === readable(draft.skill.value) ? draft.skill : draft.domain;
  credit("Topic", display.topic, topicMatch);
  credit("Performance", display.performance, draft.performance);
  for (const match of draft.behavior) {
    const value = readable(match.value);
    if (display.behavior?.includes(value)) credit("Behavior", value, match);
  }
  if (draft.noteType.value !== "unclear") credit("Evidence type", display.evidenceType, draft.noteType);
  for (const tag of display.tags) {
    const words = `#${tag}`;
    const row = found.get(words.toLowerCase()) ?? { words, filed: [] };
    if (!row.filed.some(({ field }) => field === "Your tag")) {
      row.filed.unshift({ field: "Your tag", value: words });
    }
    found.set(words.toLowerCase(), row);
  }

  return {
    student: resolveCaptureStudents(draft.parsed.mentions, SAMPLE_ROSTER),
    evidenceType: display.evidenceType,
    found: [...found.values()].sort(
      (a, b) => note.indexOf(a.words) - note.indexOf(b.words),
    ),
    tags: [...new Set(display.tags)],
    evidenceNote: display.cleanText,
  };
}
