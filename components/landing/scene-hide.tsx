"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { EvidenceTypeMark } from "@/components/evidence/evidence-classification";
import { isCurrent, onStageFrame, pinnedProgress, stage } from "./elephant/stage";
import { HIDE_NOTES, KINDS } from "./landing-observations";
import { useVisit } from "./landing-visit";

/** The part of the scene that is about the visitor's own note. The rest goes round the others, one kind at a time. */
const YOURS = 0.34;
const LAST = 0.97;

export function SceneHide() {
  const { saved, read } = useVisit();
  const section = useRef<HTMLElement>(null);
  const [passing, setPassing] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const mine = saved.at(-1);
  const shown = picked ?? passing;

  useEffect(() => {
    const scene = section.current;
    if (!scene) return;
    let last: number | null = passing;
    return onStageFrame(({ height }) => {
      const progress = pinnedProgress(scene, height);
      const at = progress < YOURS ? null : Math.min(KINDS.length - 1, Math.floor(((progress - YOURS) / (LAST - YOURS)) * KINDS.length));
      // Scrolling on takes over from whatever was picked.
      if (at !== last) {
        last = at;
        setPassing(at);
        setPicked(null);
      }
      if (shown !== null && isCurrent(scene.getBoundingClientRect(), height)) {
        stage.lit = { notes: [KINDS[shown].entry.place], label: false };
      }
    });
  }, [shown, passing]);

  return (
    <section
      ref={section}
      data-scene="hide"
      data-ground="#bfe6d5"
      data-part={shown === null ? "yours" : "kinds"}
      aria-labelledby="hide-heading"
      className="scene hide-scene"
    >
      <div className="pinned under">
        <div data-stand="hide" className="stand hide-stand" />
        {/* Stands in for the elephant's side when it is not drawn. */}
        <p aria-hidden="true" className="hide-words">
          {HIDE_NOTES.slice(0, 5).join(". ")}.{" "}
          <mark>{mine ? mine.note : "Nothing here yet."}</mark>{" "}
          {HIDE_NOTES.slice(5, 20).join(". ")}.
        </p>
      </div>
      <div className="pinned over">
        <div className="hide-card">
          <div className="hide-yours">
            <h2 id="hide-heading">{mine ? "There it is, word for word." : "This spot is yours."}</h2>
            <p>
              {mine
                ? `It goes with ${mine.student} and nobody else. Everything else on here is something a teacher noticed too.`
                : read.problem
                  ? "There’s no finished note to put here yet. Everything around it is something a teacher noticed."
                  : "Your note is still a draft, so there’s nothing here to remember. Everything around it is something a teacher noticed."}
            </p>
          </div>
          <div className="hide-kinds">
            <h3>It’s not only for classwork.</h3>
            <ul>
              {KINDS.map(({ name, entry }, index) => (
                <li key={name}>
                  <button type="button" aria-pressed={index === shown} onClick={() => setPicked(index)} onFocus={() => setPicked(index)}>
                    <EvidenceTypeMark label={entry.photo ? undefined : entry.type} /> {name}
                  </button>
                  <p>
                    {entry.photo && <Image src={entry.photo} alt="" width={120} height={90} unoptimized />}
                    <span><strong>{entry.student}</strong> {entry.note}</span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
