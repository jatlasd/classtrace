import { clamp, ease, mix } from "../elephant/matrix";

/** A stretch of the walkthrough, in screens scrolled since it pinned. */
type Stretch = readonly [from: number, to: number];

/** What happens to the note, in order. The elephant's postures in acts.ts follow the same times. */
export const SCRIPT = {
  typing: [0.08, 0.6],
  captured: 0.72,
  takeCard: [0.8, 1],
  toReview: [0.98, 2.1],
  giveCard: [2.04, 2.3],
  filed: 2.38,
  rewording: [2.56, 3.06],
  approved: 3.18,
  takeCardBack: [3.44, 3.64],
  toTimeline: [3.62, 4.74],
  hangCard: [4.68, 4.92],
  later: [5.04, 5.2, 5.36, 5.52],
  filtered: 5.74,
  takeTag: [5.86, 6.1],
  toExplore: [6.08, 7.2],
  giveTag: [7.14, 7.4],
  found: 7.44,
  narrowed: 7.66,
  printed: [7.84, 8],
  takePage: [8.04, 8.22],
  toReport: [8.2, 9.32],
  givePage: [9.24, 9.54],
} as const satisfies Record<string, number | readonly number[]>;

/** How many screens the whole walkthrough takes to scroll through. */
export const SCREENS = 9.8;

export const STATIONS = [
  { id: "capture", name: "Capture", at: 0 },
  { id: "review", name: "Review", at: 2.46 },
  { id: "timeline", name: "Timeline", at: 5.6 },
  { id: "explore", name: "Explore", at: 7.52 },
  { id: "report", name: "Report", at: 9.62 },
] as const;
export type StationId = (typeof STATIONS)[number]["id"];

const WALKS: readonly Stretch[] = [SCRIPT.toReview, SCRIPT.toTimeline, SCRIPT.toExplore, SCRIPT.toReport];

/** How many stations along the elephant has walked. It keeps an even pace between setting off and stopping. */
export const walkedAt = (time: number) =>
  WALKS.reduce((sum, [from, to]) => sum + mix(clamp((time - from) / (to - from)), ease(from, to, time), 0.5), 0);

export const stationAt = (time: number) => STATIONS[Math.round(walkedAt(time))].id;

/** One place something is put down: when it arrives there, and when the trunk takes it away again. */
type Stop = { slot: string; give?: Stretch; take?: Stretch };

export const CARD: readonly Stop[] = [
  { slot: "capture", take: SCRIPT.takeCard },
  { slot: "review", give: SCRIPT.giveCard, take: SCRIPT.takeCardBack },
  { slot: "timeline", give: SCRIPT.hangCard },
];
export const TAG: readonly Stop[] = [
  { slot: "filter", take: SCRIPT.takeTag },
  { slot: "applied", give: SCRIPT.giveTag },
];
export const PAGE: readonly Stop[] = [
  { slot: "printer", take: SCRIPT.takePage },
  { slot: "report", give: SCRIPT.givePage },
];

/** Which slot something is nearest to, and how far it is from there into the trunk: 0 lies in the slot and 1 is held. */
export function carriedAt(stops: readonly Stop[], time: number) {
  let index = 0;
  while (index + 1 < stops.length && time >= (stops[index].take![1] + stops[index + 1].give![0]) / 2) index++;
  const { slot, give, take } = stops[index];
  return { slot, held: Math.max(give ? 1 - ease(...give, time) : 0, take ? ease(...take, time) : 0) };
}

/** Screens before something is picked up, and after it is put down, that the trunk is on it. */
const BEFORE = 0.2;
const AFTER = 0.05;

/** Whether the trunk is reaching for something, holding it or letting go of it. */
export const isInHand = (stops: readonly Stop[], time: number) =>
  stops.some(({ take }, index) => take && time > take[0] - BEFORE && time < stops[index + 1].give![1] + AFTER);
