// @vitest-environment jsdom

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { glide } from "./glide";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("scrollY", 0);
  vi.stubGlobal("scrollTo", ({ top }: { top: number }) => vi.stubGlobal("scrollY", top));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("scrolls all the way there without jumping", () => {
  glide(1500);
  let furthest = 0;
  for (let last = 0; last < 1500; last = window.scrollY) {
    vi.advanceTimersByTime(16);
    furthest = Math.max(furthest, window.scrollY - last);
  }
  expect(window.scrollY).toBe(1500);
  expect(furthest).toBeLessThan(40);
});

it.each(["wheel", "touchstart", "pointerdown", "keydown"])("gives way to the visitor on %s", (event) => {
  glide(1500);
  vi.advanceTimersByTime(600);
  window.dispatchEvent(new Event(event));
  const stopped = window.scrollY;
  expect(stopped).toBeGreaterThan(0);
  vi.advanceTimersByTime(5000);
  expect(window.scrollY).toBe(stopped);
});
