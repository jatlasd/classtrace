import { parseRawNote } from "@/lib/note-processing/parse-raw-note";
import {
  resolveCaptureStudents,
  type CaptureRosterStudent,
  type CaptureStudentResolution,
} from "@/lib/students/resolve-capture-students";

/** A typed name, or one the composer marked when it was chosen from a list. */
const NAME = String.raw`@(?:\[[^\]\n]*\]\([^)\n]*\)|[a-zA-Z0-9_-]+)`;
/** Names side by side, however they are joined: "@Mary, @Jeff and @Nina". */
const NAMES = String.raw`${NAME}(?:(?:[\s,;&+/]|\band\b)*${NAME})*`;

/** One student's copy of the note. */
export type StudentNote = {
  rawNote: string;
  students: CaptureStudentResolution;
};

/** Each student named, once, as first typed. */
export function listMentions(rawNote: string): string[] {
  const mentions = new Map<string, string>();
  for (const mention of parseRawNote(rawNote).mentions) {
    const handle = mention.toLowerCase();
    if (!mentions.has(handle)) mentions.set(handle, mention);
  }
  return [...mentions.values()];
}

/**
 * Gives every student named the same note, with only their own name in it.
 *
 * The names must be side by side. In "@Mary helped @Jeff" they are not, and the
 * same words would not be true of both, so nobody gets a note.
 */
export function shareNote(
  rawNote: string,
  roster: CaptureRosterStudent[]
): StudentNote[] {
  const names = new RegExp(NAMES, "gi");
  if (rawNote.match(names)?.length !== 1) return [];
  return listMentions(rawNote).map((mention) => ({
    rawNote: rawNote.replace(names, () => `@${mention}`),
    students: resolveCaptureStudents([mention], roster),
  }));
}

function withText(markup: string): { markup: string; text: string } {
  return {
    markup,
    text: markup.replace(/([@#])\[[^\]\n]*\]\(([^)\n]*)\)/g, "$1$2"),
  };
}

/**
 * Adds a student chosen from the list to the names already in the note, or puts
 * them first. Takes and returns the composer's marked-up note, with its text.
 */
export function addStudent(
  markup: string,
  handle: string
): { markup: string; text: string } {
  const names = markup.match(new RegExp(NAMES, "i"));
  const end = names ? names.index! + names[0].length : 0;
  const rest = markup.slice(end);
  const added = [
    markup.slice(0, end),
    names ? " " : "",
    `@[${handle}](${handle})`,
    /^[\s,.;:!?]/.test(rest) ? "" : " ",
    rest,
  ].join("");
  return withText(added);
}

/** Puts a student on the roster in place of a name that was not. */
export function replaceStudent(
  markup: string,
  mention: string,
  handle: string
): { markup: string; text: string } {
  const typed = new RegExp(`@${mention}(?![a-z0-9_-])`, "gi");
  return withText(markup.replace(typed, () => `@[${handle}](${handle})`));
}
