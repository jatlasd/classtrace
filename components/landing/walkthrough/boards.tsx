import Image from "next/image";
import type { ReactNode } from "react";
import { Camera, Check, ListFilter, Pencil, Printer } from "lucide-react";
import { NINA_TRACE, ROOM_EVIDENCE } from "../landing-observations";
import { NINA_TAG } from "../landing-visit";
import { fileNote } from "../note-filing";
import { SCRIPT, type StationId } from "./script";

/** One of Nina's saved notes. */
export type NinaNote = { id: string; date: string; note: string; tags: readonly string[]; yours?: boolean };

/** The note as it was typed in the middle of class, and as the teacher approves it. */
const ROUGH = "@nina needed help to start subtraction #getting-started";
export const EXACT = NINA_TRACE[0].note;
const FILED = fileNote(ROUGH);
const STUDENT = FILED.student.status === "resolved_one_student" ? FILED.student.student : null;
const FILED_AS = [
  FILED.evidenceType,
  ...FILED.found.flatMap(({ filed }) => filed).map(({ value }) => value).filter((value) => value[0] !== "#"),
  `#${NINA_TAG}`,
];
const PHOTOS: Record<string, string> = { "dec-2": "/landing/number-line.webp" };

/** Her name is recognized as soon as it is typed. */
const FOUND_NINA = 0.16;

const tagged = ({ tags }: { tags: readonly string[] }) => tags.includes(NINA_TAG);
const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? "" : "s"}`;

/** Words that can be typed out. Whatever is not written yet keeps its place. */
function Typed({ children }: { children: string }) {
  return (
    <span data-letters>
      <span className="written">{children}</span>
      <span className="unwritten" />
    </span>
  );
}

export function RoughWords() {
  return ROUGH.split(/([@#][\w-]+)/).filter(Boolean).map((words) =>
    /^[@#]/.test(words) ? <mark key={words}><Typed>{words}</Typed></mark> : <Typed key={words}>{words}</Typed>);
}

export function ExactWords() {
  return <Typed>{EXACT}</Typed>;
}

/*
 * Whatever comes and goes says when, in screens: `data-from` and `data-until`,
 * or `data-dim` to fade back. The flat page has no time, so it shows one moment
 * of each board: everything without an end, whatever is marked `data-flat`, and
 * nothing marked `walk-only`.
 */

/** Where the elephant takes something from or puts it down. The flat page shows what ends up in it. */
function Slot({ name, className = "", children }: { name: string; className?: string; children?: ReactNode }) {
  return <div data-slot={name} className={`slot ${className}`}>{children}</div>;
}

export function Tag() {
  return <span className="tag">#{NINA_TAG}</span>;
}

/** The page is drawn twice, once where it ends up and once in the trunk. */
export function ReportPage({ notes }: { notes: readonly NinaNote[] }) {
  const entries = notes.filter(tagged);
  return (
    <div className="report-page">
      <Image src="/brand/classtrace.svg" alt="" width={144} height={26} unoptimized />
      <p className="report-title">Evidence report</p>
      <p>
        <span>Nina, #{NINA_TAG}</span>
        <span>{count(entries.length, "note")} from {entries[0].date} to {entries.at(-1)!.date}</span>
      </p>
      <ul>
        {entries.map(({ id, date, note, yours }) => (
          <li key={id}>
            <time>{date}</time>
            <span>{yours ? <mark>{note}</mark> : note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type BoardProps = {
  notes: readonly NinaNote[];
  /** Goes to a moment in the walkthrough. */
  onGo: (station: StationId, moment?: number) => void;
};

export function CaptureBoard({ onGo }: BoardProps) {
  return (
    <div className="board board-capture">
      <p className="board-title">What happened?</p>
      <Slot name="capture"><p className="note-card"><RoughWords /></p></Slot>
      <p className="capture-who">
        <span data-from={FOUND_NINA}><Check aria-hidden="true" /> <span><strong>{STUDENT!.displayName}</strong>, {STUDENT!.classGroupName}</span></span>
        <Camera aria-hidden="true" />
      </p>
      <p className="board-foot">
        <span data-from={FOUND_NINA}>Ready to capture for {STUDENT!.displayName}.</span>
        <button type="button" className="chunk chunk-marigold" data-press={SCRIPT.captured} onClick={() => onGo("review")}>Capture</button>
      </p>
    </div>
  );
}

export function ReviewBoard({ onGo }: BoardProps) {
  return (
    <div className="board board-review">
      <p className="board-strip"><strong>Drafts to review</strong> Clears at midnight</p>
      <p className="board-who"><strong>{STUDENT!.displayName}</strong> <span>{STUDENT!.classGroupName}</span> <time>{NINA_TRACE[0].date}</time></p>
      <p className="board-label">Evidence note <Pencil aria-hidden="true" /></p>
      <Slot name="review"><p className="note-card"><ExactWords /></p></Slot>
      <div className="filed-as" data-from={SCRIPT.filed}>
        <p className="board-label">Filed as</p>
        <ul>{FILED_AS.map((value) => <li key={value}>{value}</li>)}</ul>
      </div>
      <p className="board-foot board-decision">
        <button type="button" className="chunk chunk-marigold" data-press={SCRIPT.approved} data-until={SCRIPT.approved + 0.06} onClick={() => onGo("timeline")}>
          Approve and save
        </button>
        <span className="saved" data-from={SCRIPT.approved + 0.06}><Check aria-hidden="true" /> Saved to Nina’s timeline</span>
      </p>
    </div>
  );
}

export function TimelineBoard({ notes, onGo }: BoardProps) {
  const matches = notes.filter(tagged).length;
  return (
    <div className="board board-timeline">
      <div className="board-head">
        <p className="board-who"><strong>{STUDENT!.displayName}</strong> <span>{STUDENT!.classGroupName}</span></p>
        <p className="board-count">
          {notes.slice(1).map(({ id }, index) => (
            <span key={id} data-from={index ? SCRIPT.later[index - 1] : undefined} data-until={SCRIPT.later[index]} aria-hidden="true">
              {count(index + 1, "note")}
            </span>
          ))}
          <span data-from={SCRIPT.later[notes.length - 2]} data-until={SCRIPT.filtered} data-flat>{count(notes.length, "note")}</span>
          <span data-from={SCRIPT.filtered} className="walk-only">{matches} of {count(notes.length, "note")}</span>
        </p>
        <button type="button" className="filter" data-applied={SCRIPT.filtered} data-press={SCRIPT.filtered} onClick={() => onGo("timeline", SCRIPT.filtered + 0.1)}>
          <ListFilter aria-hidden="true" /> <Slot name="filter"><Tag /></Slot>
        </button>
      </div>
      <ol className="rows">
        {notes.map((entry, index) => (
          <li key={entry.id} data-long={entry.note.length > 90 || undefined} data-from={index ? SCRIPT.later[index - 1] : undefined} data-dim={tagged(entry) ? undefined : SCRIPT.filtered}>
            <time data-from={index ? undefined : SCRIPT.hangCard[1]}>{entry.date}</time>
            {index
              ? <p>{entry.yours ? <mark>{entry.note}</mark> : entry.note}</p>
              : <Slot name="timeline"><p className="note-card"><ExactWords /></p></Slot>}
            {PHOTOS[entry.id] && <Image src={PHOTOS[entry.id]} alt="A photo of Nina’s number line." width={120} height={90} unoptimized />}
            <span data-from={index ? undefined : SCRIPT.hangCard[1]}>{entry.tags.map((tag) => `#${tag}`).join(" ")}</span>
          </li>
        )).toReversed()}
      </ol>
    </div>
  );
}

const OTHERS_ASKED = ["Eli", "Miles"];

export function ExploreBoard({ notes, onGo }: BoardProps) {
  const room = ROOM_EVIDENCE.map(({ tag, ...entry }) => ({ ...entry, tags: [tag] }));
  const everyone = [
    { student: "Nina", notes },
    ...OTHERS_ASKED.map((student) => ({ student, notes: room.filter((entry) => entry.student === student) })),
  ];
  const elsewhere = room.filter(({ student }) => student !== "Nina" && !OTHERS_ASKED.includes(student));
  const total = elsewhere.length + everyone.reduce((sum, { notes: own }) => sum + own.length, 0);
  const found = everyone.reduce((sum, { notes: own }) => sum + own.filter(tagged).length, 0);
  return (
    <div className="board board-explore">
      <p className="explore-bar">
        <span>Student</span> <span>Class</span> <span>Tags</span> <span>Dates</span> <span>Topic</span> <span>Photo</span>
      </p>
      <div className="applied">
        <Slot name="applied"><Tag /></Slot>
        <span className="tag walk-only" data-from={SCRIPT.narrowed}>Nina</span>
        <p className="board-count">
          <span data-until={SCRIPT.found} aria-hidden="true">{count(total, "note")}</span>
          <span data-from={SCRIPT.found} data-until={SCRIPT.narrowed} data-flat>{count(found, "note")}, {count(everyone.length, "student")}</span>
          <span data-from={SCRIPT.narrowed} className="walk-only">{count(notes.filter(tagged).length, "note")}, 1 student</span>
        </p>
      </div>
      <div className="everyone">
        {everyone.map(({ student, notes: own }) => (
          <div key={student} data-dim={student === "Nina" ? undefined : SCRIPT.narrowed}>
            <h4>{student}</h4>
            <ul>
              {own.map((entry) => (
                <li key={entry.date} data-dim={tagged(entry) ? undefined : SCRIPT.found} className={tagged(entry) ? undefined : "walk-only"}>
                  <time>{entry.date}</time> {entry.note}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="board-foot">
        <span data-dim={SCRIPT.found} className="walk-only">
          And {elsewhere.length} more, about {new Set(elsewhere.map(({ student }) => student)).size} other students
        </span>
        <button type="button" className="chunk chunk-marigold" data-press={SCRIPT.printed[0]} onClick={() => onGo("report")}>
          <Printer aria-hidden="true" /> Print report
        </button>
      </p>
      <Slot name="printer" />
    </div>
  );
}

export function ReportSpace({ notes }: BoardProps) {
  return <Slot name="report"><ReportPage notes={notes} /></Slot>;
}
