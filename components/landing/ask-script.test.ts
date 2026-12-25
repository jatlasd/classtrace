import { expect, it } from "vitest";
import { ACTS } from "./elephant/acts";
import { ASK, heldAt, SCREENS, stepAt } from "./ask-script";

const times = Array.from({ length: Math.round(SCREENS * 100) + 1 }, (_, i) => i / 100);

it("asks for the student, then the tag, and only then prints", () => {
  expect(stepAt(ASK.docked[1])).toBe(0);
  expect(stepAt(ASK.student)).toBe(1);
  expect(stepAt(ASK.tag)).toBe(2);
  expect(ASK.printed[0]).toBeGreaterThan(ASK.tag);
  for (let i = 1; i < times.length; i++) expect(stepAt(times[i])).toBeGreaterThanOrEqual(stepAt(times[i - 1]));
});

it("carries the page from the printer to the visitor without dropping it", () => {
  expect(heldAt(0)).toEqual({ taken: true, held: 0 });
  expect(heldAt(ASK.printed[1]).held).toBe(0);
  for (const time of times.filter((time) => time > ASK.takePage[1] && time < ASK.givePage[0])) expect(heldAt(time).held).toBe(1);
  // Changing hands never shows, because the trunk has it at the time.
  const changed = times.findIndex((time) => !heldAt(time).taken);
  expect([heldAt(times[changed - 1]).held, heldAt(times[changed]).held]).toEqual([1, 1]);
  expect(heldAt(SCREENS)).toEqual({ taken: false, held: 0 });
});

it("leaves at least half a screen of scrolling to read the page", () => {
  expect(SCREENS - ASK.givePage[1]).toBeGreaterThan(0.5);
});

it("gives the elephant its moments in the order the page scrolls through them", () => {
  for (const wide of [true, false]) {
    const acts = ACTS.filter((act) => act.wide === undefined || act.wide === wide);
    for (let i = 1; i < acts.length; i++) {
      const [before, now] = [acts[i - 1], acts[i]];
      if (before.scene !== now.scene) continue;
      const [from, to] = [before, now].map(({ enter, at }) => (enter === undefined ? 1 + at! : enter));
      expect(to).toBeGreaterThanOrEqual(from);
    }
  }
});
