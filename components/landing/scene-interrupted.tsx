"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { onStageFrame, pinnedProgress } from "./elephant/stage";
import { InterruptionPile } from "./interruptions";
import { FORGOTTEN } from "./landing-observations";

const INTERRUPTIONS = [
  ["Can I go to the bathroom?", "white"],
  ["What page are we on?", "petrol"],
  ["Is this for a grade?", "white"],
  ["Fire drill!", "marigold"],
  ["My Chromebook’s dead.", "white"],
  ["He took my pencil.", "petrol"],
  ["I don’t have a pencil.", "white"],
  ["Wait, what are we doing?", "white"],
  ["Copier’s jammed again.", "marigold"],
  ["Got a second?", "petrol"],
  ["Can you cover fourth period?", "white"],
  ["I finished. Now what?", "white"],
  ["It’s snowing!", "marigold"],
  ["There’s a bee.", "petrol"],
  ["Is it lunch yet?", "white"],
  ["Can I go to the bathroom now?", "white"],
  ["Who took the stapler?", "petrol"],
  ["Is it snowing or raining?", "white"],
  ["My mom’s calling.", "white"],
  ["Picture day!", "marigold"],
] as const;

const [SHE, SOMETHING, SUBJECT] = FORGOTTEN;
/** The words that go, last ones first. */
const LOST = ["her.", "with", "problem", "the", "of", "the first step", "do", "to", "me", "for", "waited"];

const FALL_FROM = 0.1;
const FALL_TO = 0.46;
const SWEEP = 0.52;
const SWEPT = 0.8;
/** Bubbles that land before the first word goes. After that, each one takes a word with it. */
const HARMLESS = 5;

function Lost({ children, left }: { children: string; left?: string }) {
  return (
    <span data-lost={LOST.indexOf(children)}>
      <span>{children}</span>
      {left && <span aria-hidden="true" className="left-over">{left}</span>}
    </span>
  );
}

/** A word that stays, and what it looks like once it is all there is. */
function Kept({ children, left }: { children: string; left: string }) {
  return (
    <span className="kept">
      <span>{children}</span>
      <span aria-hidden="true" className="left-over">{left}</span>
    </span>
  );
}

export function SceneInterrupted() {
  const section = useRef<HTMLElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pile = useRef<InterruptionPile | null>(null);

  useEffect(() => {
    const scene = section.current;
    const space = room.current;
    if (!scene || !space || !list.current) return;
    const bubbles = [...list.current.children] as HTMLElement[];
    const words = [...space.querySelectorAll<HTMLElement>("[data-lost]")];
    const physics = new InterruptionPile();
    pile.current = physics;
    const stop = onStageFrame(({ height, delta, still, elephant }) => {
      const pinned = getComputedStyle(space).position === "sticky" && !still;
      const box = scene.getBoundingClientRect();
      const near = box.top < height && box.bottom > 0;
      const progress = pinnedProgress(scene, height);
      scene.dataset.beat = !pinned ? "" : progress < FALL_FROM ? "seen" : progress < SWEPT - 0.03 ? "falling" : "forgotten";
      const count = Math.floor(((progress - FALL_FROM) / (FALL_TO - FALL_FROM)) * bubbles.length + 1);
      for (const word of words) word.toggleAttribute("data-gone", count - HARMLESS > Number(word.dataset.lost));
      scene.toggleAttribute("data-forgotten", count - HARMLESS > LOST.length);
      if (!pinned) {
        physics.clear();
        scene.dataset.physics = "";
        return;
      }
      scene.dataset.physics = "on";
      if (!near) return;
      const area = space.getBoundingClientRect();
      physics.resize(area.width, area.height);
      physics.show(bubbles, progress < FALL_FROM ? 0 : count, progress < SWEEP);
      physics.gate(progress >= SWEEP);
      physics.push(elephant, area.top, delta);
      if (progress > SWEPT) physics.scatter();
      if (delta > 0) physics.step(delta);
    });
    return () => {
      stop();
      physics.clear();
      pile.current = null;
    };
  }, []);

  function at(event: PointerEvent) {
    const area = room.current!.getBoundingClientRect();
    return [event.clientX - area.left, event.clientY - area.top] as const;
  }

  return (
    <section
      ref={section}
      data-scene="interrupted"
      data-ground="#a9d3f2"
      aria-labelledby="interrupted-heading"
      className="scene interrupted"
    >
      <div ref={room} className="pinned under">
        <p className="beat" data-when="seen">You notice something small.</p>
        <h2 id="interrupted-heading" className="interrupted-note">
          <Kept left={SHE}>Nina</Kept> <Lost>waited</Lost> <Lost>for</Lost> <Lost>me</Lost> <Lost>to</Lost> <Lost>do</Lost>{" "}
          <Lost left={SOMETHING}>the first step</Lost> <Lost>of</Lost> <Lost>the</Lost>{" "}
          <Kept left={SUBJECT}>subtraction</Kept> <Lost>problem</Lost> <Lost>with</Lost> <Lost>her.</Lost>
        </h2>
        <p className="beat" data-when="falling">Then the rest of fourth period happens.</p>
        <ul
          ref={list}
          aria-label="Interruptions"
          className="bubbles"
          onPointerDown={(event) => {
            const bubble = (event.target as HTMLElement).closest("li");
            if (!bubble || event.pointerType === "touch") return;
            event.currentTarget.setPointerCapture(event.pointerId);
            pile.current?.grab(bubble, ...at(event));
          }}
          onPointerMove={(event) => pile.current?.drag(...at(event))}
          onPointerUp={() => pile.current?.release()}
          onPointerCancel={() => pile.current?.release()}
        >
          {INTERRUPTIONS.map(([words, colour]) => (
            <li key={words} data-solid data-colour={colour}>
              {words}
            </li>
          ))}
        </ul>
        <p className="beat" data-when="forgotten">What were you about to write down?</p>
        <p className="forgotten interrupted-left">{FORGOTTEN.join(" ")}</p>
        <div data-stand="crossing" className="stand crossing-stand" />
      </div>
    </section>
  );
}
