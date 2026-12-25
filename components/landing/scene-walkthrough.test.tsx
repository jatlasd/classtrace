// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runStageFrame, stage } from "./elephant/stage";
import { LandingVisit, NINA_TAG, useVisit } from "./landing-visit";
import { SceneWalkthrough } from "./scene-walkthrough";
import { SCREENS, SCRIPT } from "./walkthrough/script";

const VIEW = { width: 1200, height: 800 };
const TALL = VIEW.height * (SCREENS + 1);

beforeEach(() => {
  stage.locate = () => ({ x: 500, y: 500 });
});
afterEach(() => {
  cleanup();
  stage.locate = null;
});

/** Approves a note the way the feeding scene does. */
function Approve({ note }: { note: string }) {
  const { write, approve } = useVisit();
  return <><button onClick={() => write(note, NINA_TAG)}>Write it</button><button onClick={approve}>Say so</button></>;
}
function open(note?: string) {
  render(<LandingVisit>{note && <Approve note={note} />}<SceneWalkthrough /></LandingVisit>);
  if (note) for (const name of ["Write it", "Say so"]) fireEvent.click(screen.getByRole("button", { name }));
}
const station = (name: string) => within(document.querySelector<HTMLElement>(`[data-station="${name}"]`)!);

/** jsdom has no layout, so say the scene is pinned and this many screens in. */
function scrollTo(time: number) {
  const scene = screen.getByRole("region", { name: "Now follow one note." });
  scene.querySelector<HTMLElement>(".under")!.style.position = "sticky";
  const top = -(time / SCREENS) * (TALL - VIEW.height);
  scene.getBoundingClientRect = () => ({ top, height: TALL, bottom: top + TALL }) as DOMRect;
  act(() => runStageFrame({ ...VIEW, delta: 1, still: true, elephant: { x: 300, ground: 700, scale: 100 } }));
}
const card = () => {
  const words = document.querySelector('[data-thing="card"]')!;
  const shown = words.querySelector(words.hasAttribute("data-rough") ? ".rough" : ".exact")!;
  return [...shown.querySelectorAll(".written")].map(({ textContent }) => textContent).join("");
};
const current = () => within(screen.getByRole("navigation", { name: "Through the app" }))
  .getAllByRole("button").filter((button) => button.hasAttribute("aria-current")).map(({ textContent }) => textContent);

it("carries the rough note to review, and the teacher's words from there", () => {
  open();
  scrollTo(0);
  expect(card()).toBe("");
  scrollTo(1.5);
  expect(card()).toBe("@nina needed help to start subtraction #getting-started");
  scrollTo(SCRIPT.approved);
  const saved = station("review").getByText("Saved to Nina’s timeline");
  expect(saved.hasAttribute("data-on")).toBe(false);
  scrollTo(4);
  expect(saved.hasAttribute("data-on")).toBe(true);
  expect(card()).toBe("Waited for me to do the first step of the subtraction problem with her.");

  // Going back undoes all of it.
  scrollTo(0.3);
  expect(saved.hasAttribute("data-on")).toBe(false);
  expect("@nina needed help to start subtraction #getting-started".startsWith(card())).toBe(true);
});

it("says which part of the app it has walked to", () => {
  open();
  for (const [time, name] of [[0, "Capture"], [2.5, "Review"], [5.6, "Timeline"], [7.5, "Explore"], [SCREENS, "Report"]] as const) {
    scrollTo(time);
    expect(current()).toEqual([name]);
  }
});

it("puts the ground it covers under the elephant's feet", () => {
  open();
  scrollTo(0);
  const before = stage.distance;
  const times = Array.from({ length: 21 }, (_, i) => (i / 20) * SCREENS);
  times.forEach(scrollTo);
  expect(stage.distance - before).toBeCloseTo((4 * VIEW.width) / 100);
  times.toReversed().forEach(scrollTo);
  expect(stage.distance).toBeCloseTo(before);

  // A link that lands far away does not send it running there.
  scrollTo(SCREENS);
  expect(stage.distance).toBeCloseTo(before);
});

it("ends Nina's timeline and report with the visitor's own words", () => {
  open("@nina asked for help");
  expect(station("timeline").getAllByRole("listitem")[0].textContent).toBe("Dec 14asked for help#getting-started");
  expect(station("timeline").getByText("3 of 5 notes")).toBeTruthy();
  expect(station("explore").getByText("6 notes, 3 students")).toBeTruthy();
  expect(station("report").getByText("3 notes from Nov 23 to Dec 14")).toBeTruthy();
  expect(station("report").getByText("asked for help").tagName).toBe("MARK");
});

it.each([undefined, "@mary wrote a whole paragraph"])("leaves Nina's timeline alone after %j", (note) => {
  open(note);
  expect(station("timeline").getAllByRole("listitem")).toHaveLength(4);
  expect(station("timeline").getByText("2 of 4 notes")).toBeTruthy();
  expect(station("explore").getByText("5 notes, 3 students")).toBeTruthy();
  expect(station("report").getByText("2 notes from Nov 23 to Dec 7")).toBeTruthy();
});

it("goes straight to a station when the page is flat", () => {
  open();
  const go = vi.fn();
  document.querySelector('[data-station="explore"]')!.scrollIntoView = go;
  expect(current()).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Explore" }));
  expect(go).toHaveBeenCalledOnce();
});
