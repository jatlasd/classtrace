"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type ReactNode } from "react";
import { clamp, ease, mix } from "./elephant/matrix";
import { gesture, holdOut, onStageFrame, pinnedProgress, stage, type Offer } from "./elephant/stage";
import { NINA_TRACE } from "./landing-observations";
import { useVisit } from "./landing-visit";
import {
  CaptureBoard, ExactWords, ExploreBoard, ReportPage, ReportSpace, ReviewBoard, RoughWords, Tag, TimelineBoard, type NinaNote,
} from "./walkthrough/boards";
import { glide } from "./walkthrough/glide";
import {
  CARD, carriedAt, isInHand, PAGE, SCREENS, SCRIPT, stationAt, STATIONS, TAG, walkedAt, type StationId,
} from "./walkthrough/script";
import "./walkthrough/walkthrough.css";

const WORDS: Record<StationId, { title: string; words: ReactNode }> = {
  capture: {
    title: "Write it while it’s happening.",
    words: "This is the app. One sentence, on your phone or your laptop. Use @ for the student and # for anything you want to follow. You make up the tags.",
  },
  review: {
    title: "Check it when it’s quiet.",
    words: "Rough words were fine until now. Say exactly what you saw, fix anything it filed wrong, then approve it. The elephant can’t do that part.",
  },
  timeline: {
    title: "It goes with the others.",
    words: "Every note you approve joins that one student’s timeline. Pick a tag to see how one thing has gone.",
  },
  explore: {
    title: "Ask about everybody.",
    words: "Look up a tag, a student, a class or a date. It finds your notes. It won’t tell you what they mean.",
  },
  report: {
    title: "Walk in with it on paper.",
    words: "Any answer prints as a report, with dates and your own words. That goes over better than a hunch.",
  },
};
const BOARDS = { capture: CaptureBoard, review: ReviewBoard, timeline: TimelineBoard, explore: ExploreBoard, report: ReportSpace };

/**
 * How the trunk holds each thing: which point of it is at the tip, how much
 * smaller it is than in its last slot, and how it hangs, in degrees.
 */
const HOLDS = {
  card: { stops: CARD, grip: [0.02, 0.84], size: 0.72, hang: 3 },
  tag: { stops: TAG, grip: [0.02, 0.6], size: 1, hang: 8 },
  page: { stops: PAGE, grip: [0.04, 0.7], size: 0.36, hang: 5 },
} as const;
type Thing = keyof typeof HOLDS;
/** On a tall screen it holds things up from underneath. */
const TALL_HOLDS = { card: { grip: [0.55, 0.95], size: 0.56 }, tag: { grip: [0.4, 0.85], size: 1 }, page: { grip: [0.4, 0.94], size: 0.34 } } as const;

/** Where the trunk carries things, in elephant units ahead of its middle and above the ground. */
const HELD_AT = { wide: [2.35, 1.5], tall: [2.1, 2.9] } as const;

const CHEERS = [
  { at: SCRIPT.approved + 0.06, does: "nod" },
  { at: SCRIPT.later[0], does: "flick" },
  { at: SCRIPT.found, does: "flick" },
] as const;

/** Types out the first letters of some words, and says where that leaves off. */
function typeOut(words: Element, share: number) {
  const parts = [...words.querySelectorAll("[data-letters]")];
  const texts = parts.map(({ textContent }) => textContent ?? "");
  let letters = Math.round(texts.reduce((sum, { length }) => sum + length, 0) * share);
  let end = parts[0].firstElementChild!;
  parts.forEach((part, index) => {
    const [written, unwritten] = part.children;
    const shown = texts[index].slice(0, letters);
    letters = Math.max(0, letters - texts[index].length);
    if (shown) end = written;
    if (written.textContent === shown) return;
    written.textContent = shown;
    unwritten.textContent = texts[index].slice(shown.length);
  });
  for (const { firstElementChild } of parts) firstElementChild!.toggleAttribute("data-caret", firstElementChild === end);
  const boxes = end.getClientRects();
  return boxes[boxes.length - 1] ?? null;
}

export function SceneWalkthrough() {
  const { approved } = useVisit();
  // Where the elephant is. On the flat page it is nowhere.
  const [station, setStation] = useState<StationId | null>(null);
  const section = useRef<HTMLElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const things = useRef<HTMLDivElement>(null);

  // Nina's timeline ends with the visitor's own note, if they approved one about her.
  const notes = useMemo<NinaNote[]>(() => {
    const last = NINA_TRACE[NINA_TRACE.length - 1];
    return [
      ...NINA_TRACE.slice(0, -1).map(({ id, date, note, tag }) => ({ id, date, note, tags: [tag] })),
      ...(approved?.student === "Nina" ? [{ id: last.id, date: last.date, note: approved.note, tags: approved.tags, yours: true }] : []),
    ];
  }, [approved]);

  useEffect(() => {
    const scene = section.current;
    const space = room.current;
    const line = track.current;
    if (!scene || !space || !line || !things.current) return;
    const carried = Object.fromEntries(
      [...things.current.children].map((element) => [(element as HTMLElement).dataset.thing, element]),
    ) as Record<Thing, HTMLElement>;
    const slots = Object.fromEntries(
      [...scene.querySelectorAll<HTMLElement>("[data-slot]")].map((element) => [element.dataset.slot, element]),
    );
    const card = {
      words: carried.card, rough: carried.card.querySelector(".rough")!, exact: carried.card.querySelector(".exact")!,
    };
    let time: number | null = null;
    let along: number | null = null;
    let wants: ReturnType<Offer> = null;
    const sway = { turn: 0, speed: 0, x: 0, y: 0 };

    const put = holdOut(() => wants);
    const stop = onStageFrame(({ width, height, elephant, delta, still }) => {
      const style = getComputedStyle(space);
      const pinned = style.position === "sticky";
      const box = scene.getBoundingClientRect();
      wants = null;
      if (!pinned || box.top > height || box.bottom < 0) {
        if (!pinned) line.style.transform = "";
        time = along = null;
        return;
      }
      const goal = pinnedProgress(scene, height) * SCREENS;
      // A link can land anywhere in here. There is no walking there from so far away.
      if (time !== null && Math.abs(goal - time) > 1.3) time = along = null;
      const before = time ?? goal;
      const now = still ? goal : goal + (before - goal) * Math.exp(-9 * delta);
      time = now;

      /* The ground moves under the elephant, a station at a time. */
      const walked = walkedAt(now) * width;
      line.style.transform = `translate3d(${-walked}px, 0, 0)`;
      stage.distance += (walked - (along ?? walked)) / elephant.scale;
      const speed = delta && along !== null ? (walked - along) / delta / width : 0;
      along = walked;
      setStation(stationAt(now));

      /* Everything with a time of its own appears, goes or fades then. */
      for (const element of scene.querySelectorAll<HTMLElement>("[data-from], [data-until], [data-dim], [data-press], [data-applied]")) {
        const { from, until, dim, press, applied } = element.dataset;
        element.toggleAttribute("data-on", now >= Number(from ?? applied ?? 0));
        element.toggleAttribute("data-gone", until !== undefined && now >= Number(until));
        element.toggleAttribute("data-dimmed", dim !== undefined && now >= Number(dim));
        element.toggleAttribute("data-pressed", press !== undefined && Math.abs(now - Number(press) - 0.02) < 0.04);
      }
      if (now - before < 0.4) {
        for (const { at, does } of CHEERS) if (before < at && now >= at) gesture(does);
      }

      /* The note is typed once, then the rough part gives way to the exact words. */
      const [begin, end] = SCRIPT.rewording;
      const typed = clamp((now - SCRIPT.typing[0]) / (SCRIPT.typing[1] - SCRIPT.typing[0]));
      const erased = clamp((now - begin) / ((end - begin) * 0.3));
      const reworded = clamp((now - mix(begin, end, 0.36)) / ((end - begin) * 0.64));
      const isRough = erased < 1;
      card.words.toggleAttribute("data-rough", isRough);
      card.words.toggleAttribute("data-typing", (typed > 0 && typed < 1) || (erased > 0 && reworded < 1));
      card.words.toggleAttribute("data-filed", now >= SCRIPT.hangCard[1]);
      const caret = typeOut(isRough ? card.rough : card.exact, isRough ? Math.min(typed, 1 - erased) : reworded);

      /* What the trunk is doing: carrying one of three things, or nothing. */
      const isTall = style.getPropertyValue("--tall") === "1";
      const [ahead, up] = isTall ? HELD_AT.tall : HELD_AT.wide;
      const held = { x: elephant.x + ahead * elephant.scale, y: elephant.ground - up * elephant.scale };
      const tip = stage.locate!("trunk");
      if (!still && delta) {
        const lift = (tip.y - sway.y) / delta / elephant.scale;
        const pull = clamp(-speed * 7 + lift * 2.4, -14, 14);
        for (let pass = 0; pass < 4; pass++) {
          sway.speed += ((pull - sway.turn) * 70 - sway.speed * 9) * (delta / 4);
          sway.turn += sway.speed * (delta / 4);
        }
      }
      [sway.x, sway.y] = [tip.x, tip.y];
      const area = space.getBoundingClientRect();
      for (const [name, hold] of Object.entries(HOLDS) as [Thing, (typeof HOLDS)[Thing]][]) {
        const element = carried[name];
        const { slot, held: inHand } = carriedAt(hold.stops, now);
        const place = slots[slot].getBoundingClientRect();
        const { grip: [gx, gy], size } = isTall ? TALL_HOLDS[name] : hold;
        const base = { width: element.offsetWidth, height: element.offsetHeight };
        const scale = place.width / base.width;
        const slotted = { x: place.left + gx * place.width, y: place.top + gy * base.height * scale };
        if (isInHand(hold.stops, now)) {
          wants = { x: mix(slotted.x, held.x, inHand), y: mix(slotted.y, held.y, inHand), depth: 0.25 };
        }
        // Between the slot and the trunk it closes the gap itself, so it never waits for a trunk that is still on its way.
        const own = ease(0, 0.9, inHand);
        const grip = { x: mix(slotted.x, tip.x, own), y: mix(slotted.y, tip.y, own) };
        element.style.setProperty("--lifted", String(own));
        element.style.transformOrigin = `${gx * 100}% ${gy * 100}%`;
        element.style.transform = `translate3d(${grip.x - area.left - gx * base.width}px, ${grip.y - area.top - gy * base.height}px, 0) rotate(${(hold.hang + sway.turn) * own}deg) scale(${mix(scale, size, own)})`;
      }
      carried.tag.toggleAttribute("data-on", now >= SCRIPT.takeTag[0]);
      carried.page.toggleAttribute("data-on", now >= SCRIPT.printed[0]);
      carried.page.style.setProperty("--fed", String(ease(...SCRIPT.printed, now)));

      if (wants === null && caret && ((typed > 0 && now < SCRIPT.captured) || (now > begin && now < end))) {
        wants = { x: caret.right, y: caret.top + caret.height / 2, look: true, depth: 0.5 };
      }
      const newest = SCRIPT.later.findLast((at) => now >= at);
      if (wants === null && newest && now < SCRIPT.filtered) {
        const row = scene.querySelector(`.rows [data-from="${newest}"]`)?.getBoundingClientRect();
        if (row) wants = { x: row.left + row.width * 0.3, y: row.top, look: true, depth: 0.5 };
      }
      // It lets go of the page as the visitor moves on.
      if (box.bottom < height - 2) wants = null;
    });
    return () => {
      put();
      stop();
      line.style.transform = "";
    };
  }, []);

  /** Goes to a station, or to a moment at one. On the flat page there is only the station. */
  function go(id: StationId, moment: number = STATIONS.find((stop) => stop.id === id)!.at) {
    const scene = section.current!;
    if (getComputedStyle(room.current!).position !== "sticky") {
      scene.querySelector(`[data-station="${id}"]`)!.scrollIntoView({ block: "start" });
      return;
    }
    const { top, height } = scene.getBoundingClientRect();
    glide(window.scrollY + top + (moment / SCREENS) * (height - window.innerHeight));
  }

  /** Walks to a button reached by keyboard. */
  function bringIntoView({ target }: FocusEvent<HTMLElement>) {
    const id = target.closest<HTMLElement>("[data-station]")?.dataset.station as StationId | undefined;
    if (station && id && id !== station && target.matches(":focus-visible")) go(id);
  }

  return (
    <section
      ref={section}
      id="app"
      data-scene="walkthrough"
      data-ground="#a9d3f2"
      aria-labelledby="walkthrough-heading"
      className="scene walkthrough"
      style={{ "--screens": SCREENS } as CSSProperties}
    >
      <div className="pinned over">
        <div className="walkthrough-head">
          <h2 id="walkthrough-heading">Now follow one note.</h2>
          <nav aria-label="Through the app">
            {STATIONS.map(({ id, name }) => (
              <button key={id} type="button" aria-current={id === station ? "step" : undefined} onClick={() => go(id)}>{name}</button>
            ))}
          </nav>
        </div>
      </div>
      <div ref={room} className="pinned under">
        <ol ref={track} className="stations" onFocus={bringIntoView}>
          {STATIONS.map(({ id }) => {
            const Board = BOARDS[id];
            return (
              <li key={id} data-station={id}>
                <div className="station-words">
                  <h3>{WORDS[id].title}</h3>
                  <p>{WORDS[id].words}</p>
                  {id === "report" && (
                    <a href="/landing/getting-started.pdf" target="_blank" rel="noopener noreferrer" className="plain-link">
                      See a sample report, printed earlier (PDF)
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  )}
                </div>
                <div className="station-board">
                  <Board notes={notes} onGo={go} />
                </div>
              </li>
            );
          })}
        </ol>
        <div ref={things} aria-hidden="true" className="things">
          <div data-thing="card" className="note-card">
            <p className="rough"><RoughWords /></p>
            <p className="exact"><ExactWords /></p>
          </div>
          <div data-thing="tag"><Tag /></div>
          <div data-thing="page"><ReportPage notes={notes} /></div>
        </div>
        <div data-stand="walkthrough" className="stand walkthrough-stand" />
      </div>
    </section>
  );
}
