"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { gesture, holdOut, stage } from "./elephant/stage";
import { NINA_TRACE, ROOM_EVIDENCE } from "./landing-observations";
import { NINA_TAG, useVisit } from "./landing-visit";

const EVERYONE = "";
const SHOWN = 4;
const students = [...new Set(ROOM_EVIDENCE.map(({ student }) => student))].sort();
const tags = [...new Set(ROOM_EVIDENCE.map(({ tag }) => tag))].sort();

export function SceneAsk() {
  const { approved } = useVisit();
  const [student, setStudent] = useState("Nina");
  const [tag, setTag] = useState(NINA_TAG);
  const report = useRef<HTMLDivElement>(null);

  const records = useMemo(
    () => [
      ...ROOM_EVIDENCE.map(({ tag: own, ...entry }, index) => ({ ...entry, tags: [own], index })),
      ...(approved ? [{ ...approved, date: NINA_TRACE[NINA_TRACE.length - 1].date, index: -1 }] : []),
    ],
    [approved],
  );
  const found = useMemo(
    () => records.filter((entry) =>
      (student === EVERYONE || entry.student === student) && (tag === EVERYONE || entry.tags.includes(tag))),
    [records, student, tag],
  );

  // What is in the list is what lights up on the elephant.
  useEffect(() => {
    stage.answer = {
      notes: found.map(({ index }) => index).filter((index) => index >= 0),
      label: found.some(({ index }) => index < 0),
    };
    stage.wake();
  }, [found]);

  // While the report is on screen, the trunk points it out.
  useEffect(
    () =>
      holdOut(() => {
        const box = report.current?.getBoundingClientRect();
        if (!box?.height || box.top < 0 || box.top + box.height * 0.7 > window.innerHeight) return null;
        return { x: box.right + window.innerWidth * 0.05, y: box.top + box.height * 0.35 };
      }),
    [],
  );

  function ask(change: () => void) {
    change();
    gesture("flick");
  }

  return (
    <section
      id="later"
      data-scene="ask"
      data-ground="#073f40"
      aria-labelledby="ask-heading"
      className="scene ask"
    >
      <div data-stand="ask" className="stand ask-stand">
        <Image src="/landing/elephant-ask.webp" alt="" width={1240} height={923} loading="lazy" unoptimized />
      </div>
      <div className="ask-side">
        <h2 id="ask-heading">“How much help does Nina need to get started?”</h2>
        <p className="lead">
          Somebody always asks, usually in a meeting, usually with no warning.
          Ask the elephant.
        </p>
        <div className="ask-query">
          <label>
            <span>Student</span>
            <select value={student} onChange={(event) => ask(() => setStudent(event.target.value))}>
              <option value={EVERYONE}>Everyone</option>
              {students.map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <label>
            <span>Tag</span>
            <select value={tag} onChange={(event) => ask(() => setTag(event.target.value))}>
              <option value={EVERYONE}>Any tag</option>
              {tags.map((name) => <option key={name} value={name}>#{name}</option>)}
            </select>
          </label>
          <p role="status">
            {found.length
              ? `${found.length} of ${records.length} observations`
              : "Nothing saved matches that. Try Any tag."}
          </p>
        </div>
        <ul className="ask-found" aria-label="Matching evidence">
          {found.slice(-SHOWN).map((entry) => (
            <li key={entry.student + entry.date + entry.note}>
              <span>
                <strong>{entry.student}</strong> {entry.date}
              </span>
              <p>{entry.note}</p>
            </li>
          ))}
        </ul>
        {found.length > SHOWN && <p className="ask-more">And {found.length - SHOWN} earlier, all lit up on the elephant.</p>}
      </div>
      <div ref={report} className="ask-report">
        <a href="/landing/getting-started.pdf" target="_blank" rel="noopener noreferrer" className="ask-page">
          <Image
            src="/landing/report-page.webp"
            width={1100}
            height={1424}
            sizes="(min-width: 900px) 24rem, 70vw"
            alt="Nina’s printed evidence report: three dated observations tagged #getting-started, from November 23 to December 14."
          />
        </a>
        <div>
          <h3>Then bring it on paper.</h3>
          <p>
            Any answer prints as a report with dates and your own words. That
            goes over better than a hunch. This sample was printed before you
            got here, so it doesn’t change with your note.
          </p>
          <a href="/landing/getting-started.pdf" target="_blank" rel="noopener noreferrer" className="plain-link">
            View Nina’s sample report (PDF)
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      </div>
    </section>
  );
}
