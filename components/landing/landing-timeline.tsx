"use client";

import { useState } from "react";
import { Check, ListFilter } from "lucide-react";

const observations = [
  {
    date: "Dec 14",
    note: "Started the decimal problems on her own before I reached her desk.",
    tag: "#getting-started",
  },
  {
    date: "Dec 9",
    note: "Explained why four tenths is greater than three tenths.",
    tag: "#place-value",
  },
  {
    date: "Dec 7",
    note: "Began the fractions activity after one reminder.",
    tag: "#getting-started",
  },
  {
    date: "Dec 2",
    note: "Drew a number line to compare two fractions.",
    tag: "#number-line",
  },
  {
    date: "Nov 23",
    note: "Waited for me to do the first step of the subtraction problem with her.",
    tag: "#getting-started",
  },
];

export function LandingTimeline() {
  const [filtered, setFiltered] = useState(false);
  const shown = filtered
    ? observations.filter(({ tag }) => tag === "#getting-started")
    : observations;

  return (
    <div className="rounded-2xl bg-base px-5 py-6 text-fg sm:p-8">
      <h3 className="font-display text-2xl font-semibold">Nina’s timeline</h3>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          aria-pressed={filtered}
          onClick={() => setFiltered(!filtered)}
          className="focus-ring inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line-2 bg-well px-4 font-semibold aria-pressed:bg-fg aria-pressed:text-base"
        >
          {filtered ? (
            <Check aria-hidden="true" className="size-4" />
          ) : (
            <ListFilter aria-hidden="true" className="size-4" />
          )}
          #getting-started
        </button>
        <span role="status" className="text-sm text-fg-2">
          {shown.length} of {observations.length} observations
        </span>
      </div>
      <ol className="trace mt-6">
        {shown.map(({ date, note, tag }) => (
          <li
            key={date}
            className="trace-node grid gap-x-3 pb-5 pl-7 last:pb-0 sm:grid-cols-[4rem_1fr]"
          >
            <span className="pt-0.5 text-sm font-semibold text-fg-2">{date}</span>
            <div>
              <p>{note}</p>
              <p className="mt-1 text-sm text-fg-2">{tag}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
