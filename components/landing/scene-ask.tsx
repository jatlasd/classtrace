"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent } from "react";
import { Printer } from "lucide-react";
import { EvidenceTypeMark } from "@/components/evidence/evidence-classification";
import { ASK, heldAt, SCREENS, stepAt } from "./ask-script";
import { clamp, ease, mix } from "./elephant/matrix";
import { gesture, holdOut, isCurrent, onStageFrame, pinnedProgress, stage, type Offer } from "./elephant/stage";
import { glide } from "./glide";
import { FIRST_DATE, ROOM_EVIDENCE } from "./landing-observations";
import { NINA_TAG, useVisit } from "./landing-visit";
import { ReportPage } from "./report-page";

const EVERYONE = "";
/** What has been asked so far, a filter at a time. */
const ASKED = [
  { student: EVERYONE, tag: EVERYONE },
  { student: "Nina", tag: EVERYONE },
  { student: "Nina", tag: NINA_TAG },
];
const students = [...new Set(ROOM_EVIDENCE.map(({ student }) => student))].sort();
const tags = [...new Set(ROOM_EVIDENCE.map(({ tag }) => tag))].sort();
const FIRST_PLACE = ROOM_EVIDENCE.findIndex(({ date }) => date === "Nov 24");

/** Where the trunk holds the page, in elephant units ahead of its middle and above the ground, by which point of it, and how it leans. */
const HOLDS = {
  wide: { at: [2.35, 1.5], grip: [0.97, 0.62], size: 0.42, lean: -5 },
  tall: { at: [2.1, 2.9], grip: [0.3, 0.95], size: 0.36, lean: 5 },
} as const;

export function SceneAsk() {
  const { saved, approved, nina, ninaTagged, goBack, wentBack } = useVisit();
  // On the flat page everything has been asked already.
  const [step, setStep] = useState(ASKED.length - 1);
  const [own, setOwn] = useState<{ student: string; tag: string } | null>(null);
  const section = useRef<HTMLElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const printer = useRef<HTMLSpanElement>(null);
  const page = useRef<HTMLDivElement>(null);
  /** The trunk lets go of the page to cheer. */
  const letGo = useRef(0);
  const { student, tag } = own ?? ASKED[step];

  const records = useMemo(() => {
    const room = ROOM_EVIDENCE.map(({ tag: only, ...entry }) => ({ ...entry, tags: [only], yours: false }));
    const yours = saved.map((note) => ({ ...note, date: FIRST_DATE, place: -1, yours: true }));
    return [...room.slice(0, FIRST_PLACE), ...yours, ...room.slice(FIRST_PLACE)].reverse();
  }, [saved]);
  const found = records.filter((entry) =>
    (student === EVERYONE || entry.student === student) && (tag === EVERYONE || entry.tags.includes(tag)));
  const everything = student === EVERYONE && tag === EVERYONE;

  // What the app finds is what lights up on the elephant.
  const answer = useRef(stage.lit);
  useEffect(() => {
    answer.current = everything
      ? { notes: [], label: false }
      : { notes: found.filter(({ yours }) => !yours).map(({ place }) => place), label: found.some(({ yours }) => yours) };
    stage.wake();
  });

  useEffect(() => {
    const scene = section.current;
    const space = room.current;
    const paper = page.current;
    if (!scene || !space || !paper) return;
    let time: number | null = null;
    let asked = ASKED.length - 1;
    let wants: ReturnType<Offer> = null;
    const sway = { turn: 0, speed: 0, x: 0, y: 0 };

    const put = holdOut(() => wants);
    const stop = onStageFrame(({ height, elephant, delta, still }) => {
      const style = getComputedStyle(space);
      const pinned = style.position === "sticky";
      const box = scene.getBoundingClientRect();
      wants = null;
      if (isCurrent(box, height)) stage.lit = answer.current;
      if (!pinned || box.top > height || box.bottom < 0) {
        time = null;
        if (!pinned) {
          setStep((asked = ASKED.length - 1));
          paper.style.transform = "";
        }
        return;
      }
      const goal = pinnedProgress(scene, height) * SCREENS;
      // A link can land anywhere in here, with nothing to catch up on.
      if (time !== null && Math.abs(goal - time) > 1.3) time = null;
      const before = time ?? goal;
      const now = still ? goal : goal + (before - goal) * Math.exp(-9 * delta);
      time = now;
      const next = stepAt(now);
      if (next !== asked) {
        // Scrolling on takes over from whatever the visitor chose.
        asked = next;
        setStep(next);
        setOwn(null);
        gesture("flick");
      }
      space.style.setProperty("--docked", String(ease(...ASK.docked, now)));
      space.toggleAttribute("data-handed", now >= ASK.handed);

      /* Under the app, in the trunk, or in front of the visitor. */
      const hold = style.getPropertyValue("--tall") === "1" ? HOLDS.tall : HOLDS.wide;
      const { grip: [gx, gy] } = hold;
      const tip = stage.locate!("trunk");
      if (!still && delta) {
        const push = (tip.x - sway.x) / delta / elephant.scale;
        const lift = (tip.y - sway.y) / delta / elephant.scale;
        const pull = clamp(-push * 1.6 - lift * 2.4, -14, 14);
        for (let pass = 0; pass < 4; pass++) {
          sway.speed += ((pull - sway.turn) * 70 - sway.speed * 9) * (delta / 4);
          sway.turn += sway.speed * (delta / 4);
        }
      }
      [sway.x, sway.y] = [tip.x, tip.y];
      const area = space.getBoundingClientRect();
      const base = { left: area.left + paper.offsetLeft, top: area.top + paper.offsetTop, width: paper.offsetWidth, height: paper.offsetHeight };
      const slot = printer.current!.getBoundingClientRect();
      const { taken, held } = heldAt(now);
      const scale = taken ? slot.width / base.width : 1;
      const lies = taken
        ? { x: slot.left + gx * slot.width, y: slot.top + gy * base.height * scale }
        : { x: base.left + gx * base.width, y: base.top + gy * base.height };
      const reach = { x: elephant.x - hold.at[0] * elephant.scale, y: elephant.ground - hold.at[1] * elephant.scale };
      if (now > ASK.takePage[0] - 0.2 && performance.now() > letGo.current) {
        wants = { x: mix(lies.x, reach.x, held), y: mix(lies.y, reach.y, held), depth: 0.25 };
      }
      // It closes the last of the gap itself, so it never waits for a trunk that is still on its way.
      const inTrunk = ease(0, 0.9, held);
      const at = { x: mix(lies.x, tip.x, inTrunk), y: mix(lies.y, tip.y, inTrunk) };
      const settled = !taken && inTrunk === 0;
      paper.style.setProperty("--fed", String(ease(...ASK.printed, now)));
      paper.style.setProperty("--lifted", String(taken ? inTrunk : 1));
      paper.style.transformOrigin = `${gx * 100}% ${gy * 100}%`;
      paper.style.transform = settled
        ? ""
        : `translate3d(${at.x - base.left - gx * base.width}px, ${at.y - base.top - gy * base.height}px, 0) rotate(${(hold.lean + sway.turn) * inTrunk}deg) scale(${mix(scale, hold.size, inTrunk)})`;
      paper.toggleAttribute("data-settled", settled);
      // It lets go of the page as the visitor moves on.
      if (box.bottom < height - 2) wants = null;
    });
    return () => {
      put();
      stop();
      paper.style.transform = "";
    };
  }, []);

  const pinnedAt = (time: number) => {
    const { top, height } = section.current!.getBoundingClientRect();
    return window.scrollY + top + (time / SCREENS) * (height - window.innerHeight);
  };
  const isPinned = () => getComputedStyle(room.current!).position === "sticky";

  /** Scrolls to where something reached by keyboard can be seen. */
  function bringIntoView({ target }: FocusEvent<HTMLElement>) {
    if (!isPinned() || !target.matches(":focus-visible")) return;
    const inApp = board.current!.contains(target);
    const now = (pinnedProgress(section.current!, window.innerHeight)) * SCREENS;
    if (inApp ? now < ASK.docked[1] || now > ASK.printed[0] : now < ASK.givePage[1]) {
      window.scrollTo({ top: pinnedAt(inApp ? ASK.tag + 0.1 : ASK.givePage[1] + 0.1), behavior: "instant" });
    }
  }

  function print() {
    if (isPinned()) glide(pinnedAt(ASK.givePage[1] + 0.12));
    else page.current!.scrollIntoView({ block: "start" });
  }

  function restore() {
    letGo.current = performance.now() + 1300;
    goBack();
  }

  const other = approved && approved.student !== "Nina" ? approved.student : null;
  return (
    <section
      ref={section}
      id="later"
      data-scene="ask"
      data-ground="#073f40"
      aria-labelledby="ask-heading"
      className="scene ask"
      style={{ "--screens": SCREENS } as CSSProperties}
    >
      <div ref={room} className="pinned under ask-room" onFocus={bringIntoView}>
        <div className="ask-side">
          <div className="ask-question">
            <h2 id="ask-heading">“How much help does Nina need to get started?”</h2>
            <p className="lead">Somebody always asks, usually in a meeting, usually with no warning.</p>
          </div>
          <div ref={board} className="board">
            <div className="board-filters">
              <label>
                <span>Student</span>
                <select data-set={student !== EVERYONE || undefined} value={student} onChange={(event) => ask({ student: event.target.value, tag })}>
                  <option value={EVERYONE}>Everyone</option>
                  {students.map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label>
                <span>Tag</span>
                <select data-set={tag !== EVERYONE || undefined} value={tag} onChange={(event) => ask({ student, tag: event.target.value })}>
                  <option value={EVERYONE}>Any tag</option>
                  {tags.map((name) => <option key={name} value={name}>#{name}</option>)}
                </select>
              </label>
              <p role="status">{found.length ? <>{found.length} of {records.length} <span>notes</span></> : "No notes. Try Any tag."}</p>
            </div>
            <ul aria-label="Matching evidence" className="board-rows" data-more={found.length > 5 || undefined}>
              {records.map((entry) => {
                const out = !found.includes(entry);
                return (
                  <li key={entry.student + entry.date + entry.note} data-out={out || undefined} aria-hidden={out || undefined}>
                    <div>
                      <EvidenceTypeMark label={entry.type} />
                      <span><strong>{entry.student}</strong> {entry.date}</span>
                      <p>{entry.yours ? <mark>{entry.note}</mark> : entry.note}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="board-foot">
              <button type="button" className="chunk chunk-marigold" onClick={print}>
                <Printer aria-hidden="true" /> Print report
              </button>
            </p>
            <span ref={printer} className="printer" />
          </div>
        </div>
        <div className="ask-words">
          <h3>Walk in with it on paper.</h3>
          <p>Any search prints like this, with the dates and the words you approved.</p>
          <p role="status">
            {ninaTagged
              ? wentBack
                ? "There it is, on the first line. What the three of them add up to is your call."
                : "Yours is the first line. It didn’t look like much in November. What the three of them add up to is your call."
              : nina
                ? `Yours belongs on the first line. You saved it without #${NINA_TAG}, so this search can’t find it.`
                : `There’s a strip missing. You noticed something on November 23, and then there was a fire drill.${other ? ` Your note about ${other} is safe with ${other}.` : ""}`}
          </p>
        </div>
        <div ref={page} className="ask-page">
          <ReportPage nina={nina} tagged={ninaTagged} late={wentBack} onGoBack={restore} />
        </div>
        <div data-stand="ask" className="stand ask-stand">
          <Image src="/landing/elephant-ask.webp" alt="" width={1240} height={923} loading="lazy" unoptimized />
        </div>
      </div>
    </section>
  );

  function ask(changed: { student: string; tag: string }) {
    setOwn(changed);
    gesture("flick");
  }
}
