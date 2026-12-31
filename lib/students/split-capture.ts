import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

/**
 * Turns one capture into what each student named in it will receive. Only
 * lines and names decide, never the meaning of a sentence:
 *
 * - A line that starts with names is for those students.
 * - Lines above the first name, and tags on lines after the last one, are for
 *   everyone.
 * - Anything else could be about more than one student, so it is a question
 *   for the teacher. Nothing can be captured until it is answered.
 *
 * With one student there is nothing to divide, so the note stays as typed.
 */

/** What one student receives. It becomes a draft that knows of no other. */
export type CaptureShare = {
  /** The name as typed, without its @. */
  name: string;
  /** The same in lowercase, which is how the roster keeps handles. */
  handle: string;
  /** Null until review, for a name that is not on the roster. */
  student: CaptureRosterStudent | null;
  rawNote: string;
};

export type CaptureQuestion =
  | { kind: "too_many"; count: number }
  /** Someone is named after a line has already started. */
  | {
      kind: "name_inside";
      line: number;
      handle: string;
      /** The line starts with other words and names nobody else. */
      isOnlyName: boolean;
      /** Words that would be for everyone if each name started a line. */
      forEveryone: string;
    }
  /** The line could be about the students above it, or about everyone. */
  | { kind: "whose_line"; line: number; text: string; above: string[] }
  | { kind: "unfinished_name" };

export type SplitCapture = {
  shares: CaptureShare[];
  question: CaptureQuestion | null;
};

/** A typed name, or one the composer marked when it was chosen from a list. */
const NAME = String.raw`@(?:\[[^\]\n]*\]\([^)\n]*\)|[a-zA-Z0-9_-]+)`;
const NAMES = String.raw`${NAME}(?:[\s,&+/]*(?:\band\s+)?${NAME})*`;
const EACH_NAME = /@(?:\[[^\]\n]*\]\(([^)\n]*)\)|([a-zA-Z0-9_-]+))/g;
/** A list marker before the names is allowed, as in a pasted list. */
const LEADING_NAMES = new RegExp(
  String.raw`^\s*(?:(?:[-*•]|\d{1,2}[.)])\s+)?(${NAMES})\s*[,;:]?`,
  "i"
);
const TAG = /^#[a-zA-Z0-9_-]+$/;

type Line = {
  /** Who the line starts with. Empty when it names nobody first. */
  handles: string[];
  text: string;
};

/** Each name once, by its handle, as it was first typed. */
function namesIn(text: string): Map<string, string> {
  const names = new Map<string, string>();
  for (const [, chosen, typed] of text.matchAll(EACH_NAME)) {
    const name = chosen ?? typed;
    const handle = name.toLowerCase();
    if (!names.has(handle)) names.set(handle, name);
  }
  return names;
}

const handlesIn = (text: string): string[] => [...namesIn(text).keys()];

const hasOnlyTags = (text: string): boolean =>
  text.split(/[\s,]+/).every((word) => !word || TAG.test(word));

function readLine(line: string): Line {
  const [start = "", names = ""] = line.match(LEADING_NAMES) ?? [];
  return { handles: handlesIn(names), text: line.slice(start.length).trim() };
}

export function splitCapture(
  note: string,
  roster: CaptureRosterStudent[]
): SplitCapture {
  const names = namesIn(note);
  const everyone = [...names.keys()];
  const shareWith = (handle: string, rawNote: string): CaptureShare => ({
    name: names.get(handle) ?? handle,
    handle,
    student:
      roster.find(
        ({ mentionHandle }) => mentionHandle.toLowerCase() === handle
      ) ?? null,
    rawNote,
  });

  if (everyone.length <= 1) {
    const shares = everyone.map((handle) => shareWith(handle, note.trim()));
    return { shares, question: null };
  }

  const lines = note.split("\n").map(readLine);
  let question: CaptureQuestion | null =
    everyone.length > INPUT_LIMITS.studentsPerCapture
      ? { kind: "too_many", count: everyone.length }
      : null;
  const lastNamed = lines.findLastIndex(({ handles }) => handles.length > 0);
  let above: string[] = [];
  const undecided = new Set<Line>();

  lines.forEach((line, index) => {
    const { handles, text } = line;
    // Naming a line's only student again changes nothing about who it is for.
    const inside = handlesIn(text).find(
      (handle) => handles.length !== 1 || handles[0] !== handle
    );
    if (inside) {
      undecided.add(line);
      const startsWithWords = handles.length === 0;
      question ??= {
        kind: "name_inside",
        line: index,
        handle: inside,
        isOnlyName: startsWithWords && handlesIn(text).length === 1,
        forEveryone:
          startsWithWords && above.length === 0
            ? text.slice(0, text.search(EACH_NAME)).trim()
            : "",
      };
    }
    if (handles.length > 0) {
      above = handles;
      return;
    }
    if (text === "@") {
      undecided.add(line);
      question ??= { kind: "unfinished_name" };
      return;
    }
    if (!text || (index > lastNamed && hasOnlyTags(text))) return;
    // Below names that are everyone, both answers are the same.
    if (above.length === 0 || above.length === everyone.length) return;
    undecided.add(line);
    question ??= { kind: "whose_line", line: index, text, above };
  });

  const shares = everyone.map((handle) => {
    const own = lines.filter(
      (line) =>
        line.text &&
        !undecided.has(line) &&
        (line.handles.length === 0 || line.handles.includes(handle))
    );
    const text = own.map((line) => line.text).join("\n");
    return shareWith(handle, `@${names.get(handle)} ${text}`.trim());
  });
  return { shares, question };
}

// Answers and choices. Each one changes the note the teacher is looking at, so
// what they see is always what decides. They work on the composer's own text,
// and say which line the teacher would go on writing in.

export type EditedNote = { note: string; line: number };

const chosen = (handle: string) => `@[${handle}](${handle})`;

/** Starts a new line at every name that is not at the start of its line. */
export function startLinesAtNames(note: string, line: number): EditedNote {
  const lines = note.split("\n");
  const [start = ""] = lines[line].match(LEADING_NAMES) ?? [];
  const laterNames = new RegExp(String.raw`[\s,;&+/]*(${NAMES})`, "gi");
  const divided = (
    start + lines[line].slice(start.length).replace(laterNames, "\n$1")
  ).split("\n");
  lines.splice(line, 1, ...divided);
  return { note: lines.join("\n"), line: line + divided.length - 1 };
}

export function giveLineTo(
  note: string,
  line: number,
  handles: string[]
): EditedNote {
  const lines = note.split("\n");
  lines[line] = `${handles.map(chosen).join(" ")} ${lines[line].trimStart()}`;
  return { note: lines.join("\n"), line };
}

/** Lines above the first name are for everyone, so the line moves there. */
export function giveLineToEveryone(note: string, line: number): EditedNote {
  const lines = note.split("\n");
  const [moved] = lines.splice(line, 1);
  const firstNamed = Math.max(
    0,
    lines.findIndex((text) => LEADING_NAMES.test(text))
  );
  lines.splice(firstNamed, 0, moved);
  return { note: lines.join("\n"), line: firstNamed };
}

/** With one student every line is theirs, so each one says so. */
function nameEveryLine(note: string, handle: string): string {
  return note
    .split("\n")
    .map((text) =>
      !text.trim() || LEADING_NAMES.test(text)
        ? text
        : `${chosen(handle)} ${text.trimStart()}`
    )
    .join("\n");
}

/**
 * Adds a student chosen from the list. What was written while there was one
 * student stays theirs. The new student starts a line, or joins names that have
 * nothing written yet.
 */
export function addStudent(note: string, handle: string): EditedNote {
  const name = `${chosen(handle)} `;
  const named = handlesIn(note);
  const kept = named.length === 1 ? nameEveryLine(note, named[0]) : note;
  const last = kept.slice(kept.lastIndexOf("\n") + 1);
  const { handles, text } = readLine(last);
  let added = `${kept.trimEnd()}\n${name}`;
  if (named.length === 0) added = name + note;
  else if (!last.trim()) added = kept + name;
  else if (handles.length > 0 && !text) added = `${kept.trimEnd()} ${name}`;
  return { note: added, line: added.split("\n").length - 1 };
}

/** The composer's text without its marks, as the teacher reads it. */
export function readComposerText(markup: string): string {
  return markup.replace(/([@#])\[[^\]\n]*\]\(([^)\n]*)\)/g, "$1$2");
}
