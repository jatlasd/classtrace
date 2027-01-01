"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useState } from "react";
import { RelativeDay } from "@/components/evidence/relative-day";
import { StudentInitial } from "@/components/students/student-initial";
import {
  FILTER_ROW_CLASS_NAME,
  FilterPill,
} from "@/components/ui/filter-pill";
import { routes } from "@/lib/routes";
import type { StudentEvidenceActivity } from "@/lib/students/student-evidence-activity";
import { cn } from "@/lib/utils";

type OverviewStudent = {
  id: string;
  displayName: string;
  mentionHandle: string;
  classGroupId: string;
  activity?: StudentEvidenceActivity;
};

type OverviewClass = { id: string; name: string };

const LINK_CLASS_NAME =
  "focus-ring rounded-sm font-semibold text-fg underline decoration-line-2 underline-offset-4 hover:decoration-fg";

const classHref = (id: string) => `${routes.roster}?classId=${id}`;

/** Longest without a note first, starting with anyone who has none. */
function byLastNote(left: OverviewStudent, right: OverviewStudent): number {
  return (
    (left.activity?.lastEvidenceDate ?? "").localeCompare(
      right.activity?.lastEvidenceDate ?? ""
    ) || left.displayName.localeCompare(right.displayName)
  );
}

function describeQuiet(students: OverviewStudent[]): string {
  const quiet = students.filter(
    ({ activity }) => !activity || activity.isQuiet
  ).length;
  if (students.every(({ activity }) => !activity)) return "No notes yet.";
  if (quiet === 0) return "Everyone has a note from the last two weeks.";
  return `${quiet} ${quiet === 1 ? "has" : "have"} no note from the last two weeks.`;
}

function StudentRow({
  student: { id, displayName, activity },
  className,
}: {
  student: OverviewStudent;
  /** Shown when the row is not already under its class. */
  className?: string;
}) {
  return (
    <li>
      <Link
        href={routes.student(id)}
        className="focus-ring -mx-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2 py-3 hover:bg-well sm:grid-cols-[auto_minmax(0,13rem)_minmax(0,1fr)_7rem_4.5rem] sm:gap-x-4"
      >
        <span className="row-span-2 self-start sm:row-span-1 sm:self-center">
          <StudentInitial name={displayName} />
        </span>
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <span className="block font-display text-xl font-semibold leading-tight">
            {displayName}
          </span>
          {className ? (
            <span className="block text-[13px] leading-snug text-fg-2">
              {className}
            </span>
          ) : null}
        </span>
        <span className="col-span-2 col-start-2 row-start-2 min-w-0 truncate text-[15px] text-fg-2 sm:col-span-1 sm:col-start-auto sm:row-start-auto">
          {activity ? activity.lastEvidence : "No notes yet"}
        </span>
        <span
          className={cn(
            "col-start-3 row-start-1 pt-0.5 text-right text-sm text-fg-2 first-letter:uppercase max-sm:self-start sm:col-start-auto sm:row-start-auto sm:pt-0",
            activity?.isQuiet && "font-semibold text-live"
          )}
        >
          {activity ? <RelativeDay value={activity.lastEvidenceDate} /> : null}
        </span>
        <span className="text-right text-sm tabular-nums text-fg-2 max-sm:sr-only">
          {activity?.evidenceCount ?? 0} saved
        </span>
      </Link>
    </li>
  );
}

export function StudentsOverview({
  classes,
  students,
}: {
  classes: OverviewClass[];
  students: OverviewStudent[];
}) {
  const [classId, setClassId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [isByLastNote, setIsByLastNote] = useState(false);
  const shownClass = classes.find(({ id }) => id === classId);
  const needle = name.trim().replace(/^@/, "").toLowerCase();
  const inClass = students.filter(
    ({ classGroupId }) => !shownClass || classGroupId === shownClass.id
  );
  const shown = inClass.filter(({ displayName, mentionHandle }) =>
    `${displayName} ${mentionHandle}`.toLowerCase().includes(needle)
  );
  const groups = classes
    .filter(({ id }) => !shownClass || id === shownClass.id)
    .map((group) => ({
      ...group,
      students: shown.filter(({ classGroupId }) => classGroupId === group.id),
    }))
    .filter((group) => !needle || group.students.length > 0);

  return (
    <div>
      {students.length > 0 ? (
        <p className="text-[15px] leading-relaxed text-fg-2">
          {inClass.length} {inClass.length === 1 ? "student" : "students"}
          {shownClass ? ` in ${shownClass.name}` : ""}.{" "}
          {inClass.length > 0 ? describeQuiet(inClass) : ""}{" "}
          {inClass.length > 1 ? (
            <button
              type="button"
              className={LINK_CLASS_NAME}
              onClick={() => setIsByLastNote(!isByLastNote)}
            >
              {isByLastNote ? "Sort by name" : "Longest without a note first"}
            </button>
          ) : null}
        </p>
      ) : null}

      {students.length > 0 ? (
        // The header has the same search from `lg` up.
        <div className="relative mt-4 lg:hidden">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-fg-2"
          />
          <input
            type="text"
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Find a student"
            placeholder="Find a student"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="field rounded-full! bg-plate! pl-11!"
          />
        </div>
      ) : null}

      {classes.length > 1 ? (
        <div
          role="group"
          aria-label="Show a class"
          className={cn(FILTER_ROW_CLASS_NAME, "mt-4")}
        >
          {[{ id: null, name: "All classes" }, ...classes].map((option) => {
            const isOn = option.id === (shownClass?.id ?? null);
            return (
              <FilterPill
                key={option.id ?? "all"}
                on={isOn}
                aria-pressed={isOn}
                onClick={() => setClassId(option.id)}
                className="max-w-72"
              >
                <span className="truncate">{option.name}</span>
              </FilterPill>
            );
          })}
        </div>
      ) : null}

      {needle && shown.length === 0 ? (
        <p role="status" className="py-10 text-[15px] text-fg-2">
          Nobody by that name{shownClass ? ` in ${shownClass.name}` : ""}.
        </p>
      ) : isByLastNote ? (
        <ul
          aria-label="Students, longest without a note first"
          className="mt-6 divide-y divide-line border-t-2 border-fg"
        >
          {[...shown].sort(byLastNote).map((student) => (
            <StudentRow
              key={student.id}
              student={student}
              className={
                shownClass
                  ? undefined
                  : classes.find(({ id }) => id === student.classGroupId)?.name
              }
            />
          ))}
        </ul>
      ) : (
        <div className="mt-7 space-y-10">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`class-${group.id}`}>
              <div className="flex items-center justify-between gap-x-4 border-b-2 border-fg pb-1">
                <h2
                  id={`class-${group.id}`}
                  className="min-w-0 font-display text-2xl font-semibold leading-tight [overflow-wrap:anywhere]"
                >
                  {group.name}
                </h2>
                <Link
                  href={classHref(group.id)}
                  aria-label={`Add or edit students in ${group.name}`}
                  className={cn(
                    LINK_CLASS_NAME,
                    "inline-flex min-h-11 shrink-0 items-center text-sm text-fg-2"
                  )}
                >
                  Add or edit<span className="max-sm:hidden">&nbsp;students</span>
                </Link>
              </div>
              {group.students.length > 0 ? (
                <ul className="divide-y divide-line">
                  {group.students.map((student) => (
                    <StudentRow key={student.id} student={student} />
                  ))}
                </ul>
              ) : (
                <p className="py-4 text-[15px] text-fg-2">
                  Nobody is in this class yet.
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
