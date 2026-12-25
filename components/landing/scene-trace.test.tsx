// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { runStageFrame, stage } from "./elephant/stage";
import { HIDE_NOTES } from "./landing-observations";
import { LandingVisit } from "./landing-visit";
import { SceneFeed } from "./scene-feed";
import { SceneTrace } from "./scene-trace";

afterEach(cleanup);

const VIEW = { width: 1000, height: 700 };
const TALL = 3000;
const APART = 300;

/** jsdom has no layout, so stand the poles 300px apart in a pinned scene, and let the last note fill it. */
function open({ approve = false } = {}) {
  render(<LandingVisit><SceneFeed /><SceneTrace /></LandingVisit>);
  if (approve) fireEvent.click(screen.getByRole("button", { name: "Approve and save" }));
  const scene = screen.getByRole("region", { name: "Then three weeks go by." });
  const list = screen.getByRole("list", { name: "Nina’s timeline" });
  list.parentElement!.style.position = "sticky";
  [...list.children].forEach((item, index, { length }) => {
    Object.defineProperty(item, "offsetLeft", { value: index * APART });
    Object.defineProperty(item, "offsetWidth", { value: index === length - 1 ? VIEW.width : APART });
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
const walkedPast = () => [...document.querySelectorAll("li[data-walked] time")].map((date) => date.textContent);
const lit = () => stage.lit.notes.map((place) => HIDE_NOTES[place]);

it("highlights each note as the elephant passes it, on the timeline and on its side", () => {
  const walkTo = open({ approve: true });

  walkTo(0);
  expect(walkedPast()).toEqual([]);
  expect(lit()).toEqual([]);

  walkTo(0.3);
  expect(walkedPast()).toEqual(["Nov 23", "Dec 2"]);
  // The visitor's own note is on the elephant's patch, not among the printed ones.
  expect(lit()).toEqual(["Nina: Drew a number line to compare two fractions"]);
  expect(stage.lit.label).toBe(true);

  walkTo(1);
  expect(walkedPast()).toEqual(["Nov 23", "Dec 2", "Dec 7", "Dec 9", "Dec 14"]);
  expect(lit()).toHaveLength(4);

  walkTo(0);
  expect(walkedPast()).toEqual([]);
  expect(lit()).toEqual([]);
});

it("walks past an empty day when nothing was saved, and finishes before the scene does", () => {
  const walkTo = open();
  const [first] = document.querySelectorAll(".trace-track li");
  expect(first.textContent).toBe("Nov 23There was a fire drill.");
  expect(first.hasAttribute("data-bare")).toBe(true);
  walkTo(0.85);
  expect(walkedPast()).toHaveLength(5);
});
