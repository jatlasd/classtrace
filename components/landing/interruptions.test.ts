// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { InterruptionPile } from "./interruptions";

function bubble(width: number) {
  const element = document.createElement("li");
  Object.defineProperty(element, "offsetWidth", { value: width });
  Object.defineProperty(element, "offsetHeight", { value: 60 });
  return element;
}
const leftOf = (element: HTMLElement) => Number(/translate3d\(([-\d.]+)px/.exec(element.style.transform)?.[1]);
const away = { x: -900, ground: 780, scale: 200 };

function pileUp(bubbles: HTMLElement[]) {
  const pile = new InterruptionPile();
  pile.resize(1200, 800);
  pile.gate(false);
  for (let frame = 0; frame < 240; frame++) {
    pile.show(bubbles, 1 + Math.floor(frame / 8), true);
    pile.push(away, 0, 1 / 60);
    pile.step(1 / 60);
  }
  return pile;
}

describe("landing interruptions", () => {
  const widths = [320, 260, 180, 300, 240, 280, 200, 340];

  it("pile up inside the room", () => {
    const bubbles = widths.map(bubble);
    pileUp(bubbles);
    for (const [index, element] of bubbles.entries()) {
      expect(element.style.visibility).toBe("visible");
      expect(leftOf(element)).toBeGreaterThan(-60);
      expect(leftOf(element) + widths[index]).toBeLessThan(1260);
    }
  });

  it("are all cleared out once the elephant has walked through", () => {
    const bubbles = widths.map(bubble);
    const pile = pileUp(bubbles);
    pile.gate(true);
    for (let frame = 0; frame < 150; frame++) {
      pile.show(bubbles, bubbles.length, false);
      pile.push({ ...away, x: -900 + frame * 20 }, 0, 1 / 60);
      if (frame > 140) pile.scatter();
      pile.step(1 / 60);
    }
    for (let frame = 0; frame < 60; frame++) pile.step(1 / 60);
    for (const element of bubbles) expect(leftOf(element)).toBeGreaterThan(1200);
  });

  it("go away again when the page scrolls back up", () => {
    const bubbles = widths.map(bubble);
    const pile = pileUp(bubbles);
    pile.show(bubbles, 0, true);
    for (const element of bubbles) expect(element.style.visibility).toBe("");
  });
});
