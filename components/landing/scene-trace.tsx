"use client";

import { useEffect, useRef, useState, type FocusEvent } from "react";
import { Check, ListFilter } from "lucide-react";
import { onStageFrame, pinnedProgress, stage } from "./elephant/stage";
import { NINA_TRACE, ROOM_EVIDENCE } from "./landing-observations";
import { NINA_TAG, useVisit } from "./landing-visit";

const LAST = NINA_TRACE[NINA_TRACE.length - 1];
/** Where each of Nina’s notes is written on the elephant. */
const PLACES = new Map(
  ROOM_EVIDENCE.flatMap(({ student, date }, index) => (student === "Nina" ? [[date, index] as const] : [])),
);

export function SceneTrace() {
  const { approved, approve, problem, student } = useVisit();
  const [filtered, setFiltered] = useState(false);
  const section = useRef<HTMLElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);

  const mine = approved?.student === "Nina" ? approved : null;
  const entries = [
    ...NINA_TRACE.slice(0, -1).map(({ id, date, note, tag }) => ({ id, date, note, tags: [tag] })),
    ...(mine ? [{ id: LAST.id, date: LAST.date, note: mine.note, tags: mine.tags }] : []),
  ];
  const matches = entries.filter(({ tags }) => !filtered || tags.includes(NINA_TAG));

  // The ground moves under the elephant, and each note it passes is highlighted, here and on its side.
  useEffect(() => {
    const scene = section.current;
    const line = track.current;
    if (!scene || !line || !room.current) return;
    let walked: number | null = null;
    return onStageFrame(({ width, height, elephant, delta, still }) => {
      const pinned = getComputedStyle(room.current!).position === "sticky";
      const box = scene.getBoundingClientRect();
      if (!pinned || box.top > height * 1.5 || box.bottom < -height) {
        if (!pinned) line.style.transform = "";
        walked = null;
        stage.walked = [];
        return;
      }
      const items = [...line.children] as HTMLElement[];
      const [first, last] = [items[0], items[items.length - 1]];
      const stand = elephant.x + elephant.scale * 0.5;
      // Stop where the last words fit, even if the elephant has to walk past them.
      const finish = Math.min(stand, width - last.offsetWidth);
      const run = last.offsetLeft - first.offsetLeft + stand - finish;
      const goal = pinnedProgress(scene, height) * run;
      const before = walked ?? goal;
      walked = still ? goal : goal + (before - goal) * Math.exp(-9 * delta);
      const along = walked;
      line.style.transform = `translate3d(${stand - first.offsetLeft - along}px, 0, 0)`;
      if (box.top <= height) stage.distance += (along - before) / elephant.scale;
      // A note counts as passed once its pole is behind the front legs.
      const reached = first.offsetLeft + along - elephant.scale * 0.4;
      stage.walked = items.flatMap((item) => {
        const passed = item !== last && item.offsetLeft < reached;
        item.toggleAttribute("data-walked", passed);
        const { shown, place } = item.dataset;
        return passed && place && shown !== undefined && box.bottom > 0 ? [Number(place)] : [];
      });
    });
  }, []);

  /** Scrolls the page to a note reached by keyboard. */
  function bringIntoView({ target }: FocusEvent) {
    const scene = section.current;
    const line = track.current;
    const item = (target as HTMLElement).closest("li");
    if (!scene || !line || !item || getComputedStyle(room.current!).position !== "sticky") return;
    const items = [...line.children];
    const { top, height } = scene.getBoundingClientRect();
    const progress = items.indexOf(item) / (items.length - 1);
    window.scrollTo({ top: window.scrollY + top + progress * (height - window.innerHeight), behavior: "instant" });
  }

  return (
    <section
      ref={section}
      id="trace"
      data-scene="trace"
      data-ground="#ffdc7d"
      aria-labelledby="trace-heading"
      className="scene trace-scene"
    >
      <div className="pinned over">
        <div className="trace-head">
          <h2 id="trace-heading">Now follow just Nina.</h2>
          <div className="trace-filter">
            <button
              type="button"
              aria-pressed={filtered}
              onClick={() => {
                setFiltered(!filtered);
                stage.wake();
              }}
            >
              {filtered ? <Check aria-hidden="true" /> : <ListFilter aria-hidden="true" />}
              #{NINA_TAG}
            </button>
            <p role="status">
              {matches.length} of {entries.length} observations
            </p>
          </div>
        </div>
      </div>
      <div ref={room} className="pinned under trace-room">
        <ol ref={track} className="trace-track" onFocus={bringIntoView}>
          {entries.map(({ id, date, note, tags }) => {
            const shown = !filtered || tags.includes(NINA_TAG);
            return (
              <li key={id} data-shown={shown || undefined} data-place={PLACES.get(date)}>
                <div className="trace-note" aria-hidden={!shown || undefined}>
                  <time>{date}</time>
                  <p>
                    <mark>{note}</mark>
                  </p>
                  <span>{tags.map((tag) => `#${tag}`).join(" ")}</span>
                </div>
              </li>
            );
          })}
          <li className="trace-end" data-shown>
            <div className="trace-note">
              <p>
                {mine
                  ? "Three weeks of Nina, in order, with your note at the end. No single day shows you that. What it adds up to is your call."
                  : approved
                    ? `Your note is on ${approved.student}’s trace, not this one. One note, one student.`
                    : "The newest note isn’t here. You haven’t approved it, so it’s still just a draft."}
              </p>
              {!approved && !problem && student === "Nina" && (
                <button type="button" className="chunk chunk-petrol" onClick={approve}>
                  Approve it now
                </button>
              )}
            </div>
          </li>
        </ol>
        <div data-stand="trace" className="stand trace-stand" />
      </div>
    </section>
  );
}
