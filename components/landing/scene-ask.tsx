"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { gesture, stage } from "./elephant/stage";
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
    </section>
  );
}
