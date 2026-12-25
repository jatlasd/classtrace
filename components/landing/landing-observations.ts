import type { SavedEvidenceClassificationLabel } from "@/lib/evidence/evidence-classifications";

/** Fictional moments from ordinary days, as a teacher would jot them down. */
const MOMENTS = [
  "Jonah remembered exactly where we stopped",
  "Miles got started without a check-in",
  "Jeff read when I sat nearby",
  "Owen finished the practice and put it in the tray",
  "Stacy raised her hand to answer a question",
  "Jeff is really into this chapter",
  "Caleb got the answers right, no work on the page",
  "Nina asked for grid paper again",
  "Iris found the page with a little help",
  "Jeremy explained variables in his own words",
  "Tessa had plenty to say to her partner",
  "Lena asked if she could quiz herself",
  "Stacy borrowed a pencil and got going",
] as const;

/** What the visitor's own note is dated: the first of Nina’s, three weeks before anybody asks. */
export const FIRST_DATE = "Nov 23";
/** What is left of it by the end of the period, if nobody writes it down. */
export const FORGOTTEN = ["Nina...", "something...", "subtraction..."] as const;

type Entry = {
  student: string;
  date: string;
  note: string;
  tag: string;
  /** What the filing rules make of the note. */
  type: SavedEvidenceClassificationLabel;
  topic?: string;
  photo?: string;
};

const SAVED: readonly Entry[] = [
  { student: "Jeremy", date: "Nov 16", note: "Moved himself to another spot to focus and finished the last four equations.", tag: "focus", type: "Academic check-in" },
  { student: "Tessa", date: "Nov 17", note: "Copied a whole chunk of the passage for her answer.", tag: "text-evidence", type: "Academic check-in" },
  { student: "Eli", date: "Nov 18", note: "Needed two reminders to close the game.", tag: "getting-started", type: "Behavior observation" },
  { student: "Stacy", date: "Nov 19", note: "Got 7 out of 10 on the decimals quiz.", tag: "place-value", type: "Assessment observation" },
  { student: "Rowan", date: "Nov 20", note: "Called home about the missing planner.", tag: "planner", type: "Communication log" },
  { student: "Jeff", date: "Nov 24", note: "Answered the inference question after I asked him to point to one clue.", tag: "text-evidence", type: "Academic check-in" },
  { student: "Owen", date: "Nov 24", note: "Quiet today. Finished the practice and put it in the tray.", tag: "finishing", type: "Academic check-in" },
  { student: "Jeremy", date: "Dec 1", note: "Worked one problem at a time after I covered the rest of the page.", tag: "focus", type: "General observation" },
  { student: "Mary", date: "Dec 1", note: "Used her graphic organizer for the paragraph.", tag: "drafting", type: "Accommodation log" },
  { student: "Nina", date: "Dec 2", note: "Drew a number line to compare two fractions.", tag: "number-line", type: "Academic check-in", photo: "/landing/number-line.webp" },
  { student: "Miles", date: "Dec 2", note: "Brought his folder and got started without a check-in.", tag: "getting-started", type: "General observation" },
  { student: "Caleb", date: "Dec 3", note: "Used a number line, but left no other work on the page.", tag: "number-line", type: "Academic check-in" },
  { student: "Rowan", date: "Dec 4", note: "Copied the assignments into the planner when I pointed to the board.", tag: "planner", type: "General observation" },
  { student: "Nina", date: "Dec 7", note: "Began the fractions activity after one reminder.", tag: "getting-started", type: "Academic check-in", topic: "fractions" },
  { student: "Stacy", date: "Dec 8", note: "Explained to her partner why the decimal points need to line up.", tag: "place-value", type: "Academic check-in" },
  { student: "Tessa", date: "Dec 8", note: "Picked a detail that fits. Her explanation repeats it.", tag: "text-evidence", type: "Academic check-in" },
  { student: "Nina", date: "Dec 9", note: "Explained why four tenths is greater than three tenths.", tag: "place-value", type: "Academic check-in" },
  { student: "Mary", date: "Dec 10", note: "Erased the opening sentence three times. Left it and wrote the middle.", tag: "drafting", type: "Academic check-in" },
  { student: "Eli", date: "Dec 11", note: "Opened the assignment on his own, then asked where to begin.", tag: "getting-started", type: "General observation" },
  { student: "Jeff", date: "Dec 11", note: "Underlined two clues in the passage without being asked.", tag: "text-evidence", type: "Academic check-in" },
  { student: "Nina", date: "Dec 14", note: "Started the decimal problems on her own before I reached her desk.", tag: "getting-started", type: "Academic check-in", topic: "decimals" },
  { student: "Jonah", date: "Dec 14", note: "Read 84 words per minute, up from 71 in November.", tag: "fluency", type: "Progress monitoring" },
  { student: "Rowan", date: "Dec 15", note: "Planner filled in before the bell. Folder still at home.", tag: "planner", type: "General observation" },
];

/**
 * The order they are printed on the elephant in, saved ones and then moments.
 * It puts a note of each of the KINDS on its side, where the close-up can read it.
 */
const PRINTED = [
  12, 1, 13, 23, 33, 10, 14, 6, 35, 15, 11, 4, 24, 30, 20, 25, 8, 16,
  31, 34, 19, 5, 28, 27, 18, 7, 22, 2, 32, 26, 17, 3, 29, 21, 9, 0,
];
const WRITTEN = [...SAVED.map(({ student, note }) => `${student}: ${note.replace(/\.$/, "")}`), ...MOMENTS];

/** Everything written on the elephant. */
export const HIDE_NOTES: readonly string[] = PRINTED.map((index) => WRITTEN[index]);

export type RoomEntry = Entry & {
  /** Where the note is in HIDE_NOTES. */
  place: number;
};

/** One fictional teacher’s saved evidence, across three classes, oldest first. */
export const ROOM_EVIDENCE: readonly RoomEntry[] = SAVED.map((entry, index) => ({ ...entry, place: PRINTED.indexOf(index) }));

/** What Nina’s teacher saved after the visitor’s note. */
export const NINA_LATER = ROOM_EVIDENCE.filter(({ student }) => student === "Nina");

const firstWith = (matches: (entry: RoomEntry) => boolean) => ROOM_EVIDENCE.find(matches)!;
/** The same box takes all of these. */
export const KINDS: readonly { name: string; entry: RoomEntry }[] = [
  { name: "Quiz scores", entry: firstWith(({ type }) => type === "Assessment observation") },
  { name: "Accommodations", entry: firstWith(({ type }) => type === "Accommodation log") },
  { name: "Calls home", entry: firstWith(({ type }) => type === "Communication log") },
  { name: "Behavior", entry: firstWith(({ type }) => type === "Behavior observation") },
  { name: "Progress checks", entry: firstWith(({ type }) => type === "Progress monitoring") },
  { name: "Photos of work", entry: firstWith(({ photo }) => Boolean(photo)) },
];
