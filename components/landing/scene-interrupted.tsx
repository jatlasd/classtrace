"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { onStageFrame, pinnedProgress } from "./elephant/stage";
import { InterruptionPile } from "./interruptions";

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

const FALL_FROM = 0.1;
const FALL_TO = 0.5;
const SWEEP = 0.56;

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
    const physics = new InterruptionPile();
    pile.current = physics;
    const stop = onStageFrame(({ height, delta, still, elephant }) => {
      const pinned = getComputedStyle(space).position === "sticky" && !still;
      const box = scene.getBoundingClientRect();
      const near = box.top < height && box.bottom > 0;
      const progress = pinnedProgress(scene, height);
      scene.dataset.beat = !pinned ? "" : progress < FALL_FROM ? "seen" : progress < 0.42 ? "falling" : progress < 0.8 ? "buried" : "clear";
      if (!pinned) {
        physics.clear();
        scene.dataset.physics = "";
        return;
      }
      scene.dataset.physics = "on";
      if (!near) return;
      const area = space.getBoundingClientRect();
      physics.resize(area.width, area.height);
      const count = Math.floor(((progress - FALL_FROM) / (FALL_TO - FALL_FROM)) * bubbles.length + 1);
      physics.show(bubbles, progress < FALL_FROM ? 0 : count, progress < SWEEP);
      physics.gate(progress >= SWEEP);
      physics.push(elephant, area.top, delta);
      if (progress > 0.93) physics.scatter();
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
      <div className="pinned over interrupted-beats">
        <p data-when="seen">You notice something small. It matters.</p>
        <p data-when="falling">Then the rest of fourth period happens.</p>
        <p data-when="buried">What were you about to write down?</p>
        <p data-when="clear">This is why you tell an elephant.</p>
      </div>
      <div ref={room} className="pinned under">
        <h2 id="interrupted-heading" className="interrupted-note">
          Nina started the decimal problems on her own before I reached her desk.
        </h2>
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
        <div data-stand="crossing" className="stand crossing-stand" />
      </div>
    </section>
  );
}
