// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ASK, SCREENS } from "./ask-script";
import { runStageFrame, stage } from "./elephant/stage";
import { HIDE_NOTES } from "./landing-observations";
import { LandingVisit } from "./landing-visit";
import { SceneAsk } from "./scene-ask";
import { SceneFeed } from "./scene-feed";

const VIEW = { width: 1200, height: 800 };
const TALL = VIEW.height * (SCREENS + 1);

beforeEach(() => {
  stage.locate = () => ({ x: 500, y: 500 });
});
afterEach(() => {
  cleanup();
  stage.locate = null;
});

function open(note?: string, { tagged = true, approve = true } = {}) {
  render(<LandingVisit><SceneFeed /><SceneAsk /></LandingVisit>);
  if (note) fireEvent.change(screen.getByLabelText("What happened?"), { target: { value: note } });
  if (!tagged) fireEvent.click(screen.getByRole("checkbox", { name: /Tag it/ }));
  if (approve) fireEvent.click(screen.getByRole("button", { name: "Approve and save" }));
}
const scene = () => screen.getByRole("region", { name: /how much help does nina need/i });
const report = () => within(screen.getByRole("article", { name: "Printed report" }));
const entries = () => [...document.querySelectorAll(".report-entry p")].map(({ textContent }) => textContent);
const filters = () => ["Student", "Tag"].map((name) => (screen.getByLabelText(name) as HTMLSelectElement).value);
const lit = () => stage.lit.notes.map((place) => HIDE_NOTES[place]);

/** jsdom has no layout, so say the scene is pinned and this many screens in. */
function scrollTo(time: number) {
  scene().querySelector<HTMLElement>(".pinned")!.style.position = "sticky";
  const top = -(time / SCREENS) * (TALL - VIEW.height);
  scene().getBoundingClientRect = () => ({ top, height: TALL, bottom: top + TALL }) as DOMRect;
  act(() => runStageFrame({ ...VIEW, delta: 1, still: true, elephant: { x: 900, ground: 700, scale: 100 } }));
}

it("asks one filter at a time, and lights up what each one finds", () => {
  open();
  scrollTo(0.8);
  expect(filters()).toEqual(["", ""]);
  scrollTo(ASK.student + 0.05);
  expect(filters()).toEqual(["Nina", ""]);
  scrollTo(ASK.tag + 0.05);
  expect(filters()).toEqual(["Nina", "getting-started"]);
  scrollTo(ASK.tag + 0.05);
  expect(lit()).toEqual([
    "Nina: Started the decimal problems on her own before I reached her desk",
    "Nina: Began the fractions activity after one reminder",
  ]);
  expect(stage.lit.label).toBe(true);

  // Going back takes the filters off again, whatever the visitor chose.
  fireEvent.change(screen.getByLabelText("Student"), { target: { value: "Mary" } });
  scrollTo(0.8);
  expect(filters()).toEqual(["", ""]);
});

it("starts the report with the note the visitor approved, word for word", () => {
  open("@nina asked Eli to read the first question out loud");
  expect(entries()).toEqual([
    "asked Eli to read the first question out loud",
    "Began the fractions activity after one reminder.",
    "Started the decimal problems on her own before I reached her desk.",
  ]);
  expect(report().getByText("3 validated entries")).toBeTruthy();
  expect(report().getByText("Nov 23 to Dec 14, 2026")).toBeTruthy();
  expect(report().queryByRole("button")).toBeNull();
});

it("leaves a strip missing for a visitor who never saved anything, and lets them have it back", () => {
  open(undefined, { approve: false });
  expect(entries()).toHaveLength(2);
  expect(report().getByText("Nina... something... subtraction...")).toBeTruthy();
  expect(report().getByText("Dec 7 to Dec 14, 2026")).toBeTruthy();
  expect(within(scene()).getByText(/There’s a strip missing/)).toBeTruthy();

  fireEvent.click(report().getByRole("button", { name: "Go back and save it" }));
  expect(entries()[0]).toBe("waited for me to do the first step of the subtraction problem with her");
  expect(report().getByText("3 validated entries")).toBeTruthy();
  expect(report().queryByRole("button")).toBeNull();
  expect(within(scene()).getByText(/There it is, on the first line/)).toBeTruthy();
  expect(stage.label.text).toBe("waited for me to do the first step of the subtraction problem with her");
});

it("saves the visitor's own unfinished words when they go back, not the example", () => {
  open("@nina put her head down when I handed out the subtraction page", { approve: false });
  fireEvent.click(report().getByRole("button", { name: "Go back and save it" }));
  expect(entries()[0]).toBe("put her head down when I handed out the subtraction page");
  expect(screen.getByRole("button", { name: "Approved" })).toBeTruthy();
});

it("cannot find Nina's note without its tag", () => {
  open(undefined, { tagged: false });
  expect(entries()).toHaveLength(2);
  expect(report().getByText("“waited for me to do the first step of the subtraction problem with her”")).toBeTruthy();
  fireEvent.click(report().getByRole("button", { name: "Go back and tag it" }));
  expect(entries()).toHaveLength(3);
});

it("keeps another student's note out of Nina's report, before and after going back", () => {
  open("@mary wrote the whole paragraph without the starter");
  expect(entries()).toHaveLength(2);
  expect(within(scene()).getByText(/Your note about Mary is safe with Mary/)).toBeTruthy();
  fireEvent.click(report().getByRole("button", { name: "Go back and save it" }));
  expect(entries()).toHaveLength(3);
  expect(entries().join(" ")).not.toMatch(/whole paragraph/);

  // Both are saved, each under its own student.
  fireEvent.change(screen.getByLabelText("Tag"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Student"), { target: { value: "Mary" } });
  const rows = within(screen.getByRole("list", { name: "Matching evidence" })).getAllByRole("listitem");
  expect(rows.map(({ textContent }) => textContent)).toContain("Mary Nov 23wrote the whole paragraph without the starter");
});

it.each(["@nina asked for help", "@nina would not start until I sat down with her", "@nina lent Owen a pencil"])(
  "leaves what the report means to the visitor after %j", (note) => {
    open(note);
    const said = document.querySelector(".ask-words")!.textContent + entries().join(" ");
    expect(said).toMatch(/is your call/);
    expect(said).not.toMatch(/progress|improv|independen|better at|needs less|grow(n|th)/i);
  },
);
