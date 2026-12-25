"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { isCurrent, onStageFrame, pinnedProgress, stage } from "./elephant/stage";
import { FIRST_DATE, NINA_LATER } from "./landing-observations";
import { useVisit } from "./landing-visit";

const LATEST = NINA_LATER[NINA_LATER.length - 1];
/** The walk ends before the scene does, so there is time to stand and read. */
const ARRIVES = 0.84;

export function SceneTrace() {
  const { nina } = useVisit();
  const section = useRef<HTMLElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);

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
        return;
      }
      const items = [...line.children] as HTMLElement[];
      const [first, last] = [items[0], items[items.length - 1]];
      const stand = elephant.x + elephant.scale * 0.5;
      // The last note fills the screen, so the elephant walks on until it does.
      const run = last.offsetLeft - first.offsetLeft + stand - (width - last.offsetWidth);
      const goal = Math.min(1, pinnedProgress(scene, height) / ARRIVES) * run;
      const before = walked ?? goal;
      walked = still ? goal : goal + (before - goal) * Math.exp(-9 * delta);
      const along = walked;
      line.style.transform = `translate3d(${stand - first.offsetLeft - along}px, 0, 0)`;
      if (box.top <= height) stage.distance += (along - before) / elephant.scale;
      scene.toggleAttribute("data-arriving", run - along < width * 0.55);
      // A note counts as passed once its pole is behind the front legs.
      const reached = first.offsetLeft + along - elephant.scale * 0.4;
      const notes = items.flatMap((item) => {
        const passed = item === last ? run - along < width * 0.02 : item.offsetLeft < reached;
        item.toggleAttribute("data-walked", passed);
        return passed && item.dataset.place ? [Number(item.dataset.place)] : [];
      });
      if (isCurrent(box, height)) stage.lit = { notes, label: true };
    });
  }, []);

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
        <h2 id="trace-heading">Then three weeks go by.</h2>
      </div>
      <div ref={room} className="pinned under">
        <ol ref={track} aria-label="Nina’s timeline" className="trace-track">
          <li data-bare={nina ? undefined : ""}>
            <div className="trace-note">
              <time>{FIRST_DATE}</time>
              {nina ? (
                <>
                  <p><mark>{nina.note}</mark></p>
                  <span>{nina.tags.map((tag) => `#${tag}`).join(" ")}</span>
                </>
              ) : (
                <p>There was a fire drill.</p>
              )}
            </div>
          </li>
          {NINA_LATER.map((entry) => (
            <li key={entry.place} data-place={entry.place} className={entry === LATEST ? "trace-latest" : undefined}>
              <div className="trace-note">
                <time>{entry.date}</time>
                <p><mark>{entry === LATEST ? `Nina ${entry.note[0].toLowerCase()}${entry.note.slice(1)}` : entry.note}</mark></p>
                <span>#{entry.tag}</span>
                {entry.photo && <Image src={entry.photo} alt="A photo of Nina’s number line." width={160} height={120} unoptimized />}
              </div>
            </li>
          ))}
        </ol>
        <div data-stand="trace" className="stand trace-stand" />
      </div>
    </section>
  );
}
