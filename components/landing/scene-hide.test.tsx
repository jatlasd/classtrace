// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { runStageFrame, stage } from "./elephant/stage";
import { HIDE_NOTES, KINDS } from "./landing-observations";
import { LandingVisit } from "./landing-visit";
import { SceneHide } from "./scene-hide";

afterEach(cleanup);

const VIEW = { width: 1000, height: 700 };
const TALL = 2000;

function scrollTo(progress: number) {
  const scene = screen.getByRole("region", { name: "This spot is yours." });
  const top = -progress * (TALL - VIEW.height);
  scene.getBoundingClientRect = () => ({ top, height: TALL, bottom: top + TALL }) as DOMRect;
  // The first frame may change what is picked, and the next one lights it.
  for (let frame = 0; frame < 2; frame++) {
    act(() => runStageFrame({ ...VIEW, delta: 1, still: true, elephant: { x: 300, ground: 600, scale: 100 } }));
  }
}
const picked = () => screen.getAllByRole("button", { pressed: true }).map(({ textContent }) => textContent!.trim());

it("goes round every kind of evidence by itself, lighting up a note of each", () => {
  render(<LandingVisit><SceneHide /></LandingVisit>);
  scrollTo(0.1);
  expect(screen.queryAllByRole("button", { pressed: true })).toHaveLength(0);

  const seen = new Set<string>();
  for (let progress = 0.36; progress <= 1; progress += 0.04) {
    scrollTo(progress);
    const [name] = picked();
    seen.add(name);
    const { entry } = KINDS.find((kind) => kind.name === name)!;
    expect(stage.lit.notes.map((place) => HIDE_NOTES[place])).toEqual([`${entry.student}: ${entry.note.replace(/\.$/, "")}`]);
  }
  expect([...seen]).toEqual(KINDS.map(({ name }) => name));
});

it("shows the kind a visitor asks for until they scroll on", () => {
  render(<LandingVisit><SceneHide /></LandingVisit>);
  scrollTo(0.4);
  fireEvent.click(screen.getByRole("button", { name: "Behavior" }));
  scrollTo(0.4);
  expect(picked()).toEqual(["Behavior"]);
  scrollTo(0.8);
  expect(picked()).toEqual(["Progress checks"]);
});
