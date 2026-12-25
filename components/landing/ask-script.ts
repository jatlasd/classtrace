import { ease } from "./elephant/matrix";

/**
 * When everything happens once somebody asks, in screens scrolled since the
 * scene pinned. The elephant's postures in acts.ts follow the same times.
 */
export const ASK = {
  /** The question moves up to make room for the app. */
  docked: [0.3, 0.66],
  /** The app is asked for one student, then for one tag. */
  student: 0.98,
  tag: 1.28,
  printed: [1.52, 1.7],
  takePage: [1.72, 1.92],
  givePage: [2.02, 2.36],
  /** The words that go with the page. */
  handed: 2.12,
} as const;

/** How many screens it all takes to scroll through, with time to read the page. */
export const SCREENS = 2.95;

/** 0 is everybody's notes, 1 is one student's and 2 is one student's under one tag. */
export const stepAt = (time: number) => (time >= ASK.tag ? 2 : time >= ASK.student ? 1 : 0);

/** How far the page is from where it lies into the trunk: 0 lies there and 1 is held. */
export function heldAt(time: number) {
  const taken = time < (ASK.takePage[1] + ASK.givePage[0]) / 2;
  return { taken, held: taken ? ease(...ASK.takePage, time) : 1 - ease(...ASK.givePage, time) };
}
