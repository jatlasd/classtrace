// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { runStageFrame, stage } from "./elephant/stage";
import { HIDE_NOTES } from "./landing-observations";
import { LandingVisit } from "./landing-visit";
import { SceneTrace } from "./scene-trace";

afterEach(cleanup);

const VIEW = { width: 1000, height: 700 };
const TALL = 3000;
const APART = 300;

/** jsdom has no layout, so stand the poles 300px apart in a pinned scene. */
function layOut() {
  const scene = screen.getByRole("region", { name: /follow just nina/i });
  const list = screen.getByRole("list");
  list.parentElement!.style.position = "sticky";
  [...list.children].forEach((item, index) => {
    Object.defineProperty(item, "offsetLeft", { value: index * APART });
    Object.defineProperty(item, "offsetWidth", { value: APART });
  });
  return (progress: number) => {
    const top = -progress * (TALL - VIEW.height);
    scene.getBoundingClientRect = () => ({ top, height: TALL, bottom: top + TALL }) as DOMRect;
    runStageFrame({
      ...VIEW,
      delta: 1,
      still: true,
      elephant: { x: 300, ground: 600, scale: 100 },
    });
  };
}
const highlighted = () => [...document.querySelectorAll("li[data-walked] time")].map((date) => date.textContent);
const lit = () => stage.walked.map((place) => HIDE_NOTES[place]);

it("highlights each note as the elephant passes it, on the timeline and on its side", () => {
  render(<LandingVisit><SceneTrace /></LandingVisit>);
  fireEvent.click(screen.getByRole("button", { name: "Approve it now" }));
  const walkTo = layOut();

  walkTo(0);
  expect(highlighted()).toEqual([]);
  expect(lit()).toEqual([]);

  walkTo(0.3);
  expect(highlighted()).toEqual(["Nov 23", "Dec 2"]);
  expect(lit()).toEqual([
    "Nina: Waited for me to do the first step of the subtraction problem with her",
    "Nina: Drew a number line to compare two fractions",
  ]);

  // The approved note is on the elephant's own patch, not among the printed ones.
  walkTo(1);
  expect(highlighted()).toEqual(["Nov 23", "Dec 2", "Dec 7", "Dec 9", "Dec 14"]);
  expect(lit()).toHaveLength(4);

  walkTo(0);
  expect(highlighted()).toEqual([]);
  expect(lit()).toEqual([]);
});

it("lights up only the notes a tag still shows", () => {
  render(<LandingVisit><SceneTrace /></LandingVisit>);
  const walkTo = layOut();
  fireEvent.click(screen.getByRole("button", { name: "#getting-started" }));
  walkTo(1);
  expect(lit()).toEqual([
    "Nina: Waited for me to do the first step of the subtraction problem with her",
    "Nina: Began the fractions activity after one reminder",
  ]);
});
