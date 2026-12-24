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

export type TraceEntry = {
  id: string;
  date: string;
  note: string;
  tag: string;
};

/** Nina’s observations, oldest first. The last one waits for the visitor to approve it. */
export const NINA_TRACE: readonly TraceEntry[] = [
  {
    id: "nov-23",
    date: "Nov 23",
    note: "Waited for me to do the first step of the subtraction problem with her.",
    tag: "getting-started",
  },
  {
    id: "dec-2",
    date: "Dec 2",
    note: "Drew a number line to compare two fractions.",
    tag: "number-line",
  },
  {
    id: "dec-7",
    date: "Dec 7",
    note: "Began the fractions activity after one reminder.",
    tag: "getting-started",
  },
  {
    id: "dec-9",
    date: "Dec 9",
    note: "Explained why four tenths is greater than three tenths.",
    tag: "place-value",
  },
  {
    id: "dec-14",
    date: "Dec 14",
    note: "Started the decimal problems on her own before I reached her desk.",
    tag: "getting-started",
  },
];

export type RoomEntry = { student: string; date: string; note: string; tag: string };

/** One fictional teacher’s saved evidence, across three classes. */
export const ROOM_EVIDENCE: readonly RoomEntry[] = [
  { student: "Jeremy", date: "Nov 16", note: "Moved himself to another spot to focus and finished the last four equations.", tag: "focus" },
  { student: "Tessa", date: "Nov 17", note: "Copied a whole chunk of the passage for her answer.", tag: "text-evidence" },
  { student: "Eli", date: "Nov 18", note: "Needed two reminders to close the game and open the assignment.", tag: "getting-started" },
  { student: "Stacy", date: "Nov 19", note: "Used the place-value chart for every problem.", tag: "place-value" },
  { student: "Rowan", date: "Nov 20", note: "Folder made it back. The planner did not.", tag: "planner" },
  { student: "Nina", date: "Nov 23", note: "Waited for me to do the first step of the subtraction problem with her.", tag: "getting-started" },
  { student: "Jeff", date: "Nov 24", note: "Answered the inference question after I asked him to point to one clue.", tag: "text-evidence" },
  { student: "Owen", date: "Nov 24", note: "Quiet today. Finished the practice and put it in the tray.", tag: "finishing" },
  { student: "Jeremy", date: "Dec 1", note: "Worked one problem at a time after I covered the rest of the page.", tag: "focus" },
  { student: "Mary", date: "Dec 1", note: "Erased the opening sentence three times. Left it and wrote the middle.", tag: "drafting" },
  { student: "Nina", date: "Dec 2", note: "Drew a number line to compare two fractions.", tag: "number-line" },
  { student: "Miles", date: "Dec 2", note: "Brought his folder and got started without a check-in.", tag: "getting-started" },
  { student: "Caleb", date: "Dec 3", note: "Used a number line, but left no other work on the page.", tag: "number-line" },
  { student: "Rowan", date: "Dec 4", note: "Copied the assignments into the planner when I pointed to the board.", tag: "planner" },
  { student: "Nina", date: "Dec 7", note: "Began the fractions activity after one reminder.", tag: "getting-started" },
  { student: "Stacy", date: "Dec 8", note: "Explained to her partner why the decimal points need to line up.", tag: "place-value" },
  { student: "Tessa", date: "Dec 8", note: "Picked a detail that fits. Her explanation repeats it.", tag: "text-evidence" },
  { student: "Nina", date: "Dec 9", note: "Explained why four tenths is greater than three tenths.", tag: "place-value" },
  { student: "Mary", date: "Dec 10", note: "This topic sentence fits the paragraph better than the first one.", tag: "drafting" },
  { student: "Eli", date: "Dec 11", note: "Opened the assignment on his own, then asked where to begin.", tag: "getting-started" },
  { student: "Jeff", date: "Dec 11", note: "Underlined two clues in the passage without being asked.", tag: "text-evidence" },
  { student: "Jonah", date: "Dec 14", note: "Set a ten minute timer and got the first section done.", tag: "focus" },
  { student: "Rowan", date: "Dec 15", note: "Planner filled in before the bell. Folder still at home.", tag: "planner" },
];

/** Everything written on the elephant. Saved evidence comes first, so a note’s place in ROOM_EVIDENCE is its place here. */
export const HIDE_NOTES: readonly string[] = [
  ...ROOM_EVIDENCE.map(({ student, note }) => `${student}: ${note.replace(/\.$/, "")}`),
  ...MOMENTS,
];
