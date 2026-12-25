import { SCREENS, SCRIPT } from "../walkthrough/script";
import { mix } from "./matrix";
import type { Pose } from "./stage";

const REST: Pose = {
  heading: -0.42,
  fit: [4.5, 3.35],
  centre: [0.62, 1.5, 0],
  grounded: 1,
  reaching: 0,
  headYaw: 0,
  headPitch: 0,
  trumpet: 0,
  ears: 0,
  hush: 0,
  patch: 0,
};
const pose = (changes: Partial<Pose>): Pose => ({ ...REST, ...changes });

/**
 * One moment in the script. `scene` and `stand` name elements on the page.
 * `enter` counts from the scene's top reaching the bottom of the screen (0) to
 * the top (1); `at` counts through the scene after that.
 */
export type Act = {
  scene: string;
  enter?: number;
  at?: number;
  stand: string;
  /** 0 is on its stand; 1 is just off the right of the screen and -1 off the left. */
  slide?: number;
  /** Starts fresh here instead of blending from the act before. */
  cut?: boolean;
  pose: Pose;
  /** Changes for screens too narrow to show as much of it. */
  narrow?: Partial<Pose>;
};

const HERO = pose({ heading: -0.5, reaching: 1 });
const SIDE = pose({ heading: 0, fit: [5.2, 3.3] });
const LISTENING = pose({ heading: -0.3, reaching: 1, headPitch: -0.08 });
const UP_CLOSE = pose({ heading: -0.02, fit: [2.5, 1.45], centre: [0.17, 1.64, 0.8], grounded: 0, patch: 1, ears: -0.9 });
const NEARER: Partial<Pose> = { fit: [1.26, 1.26], centre: [0.16, 1.62, 0.8] };
const ASKED = pose({ heading: -2.72, hush: 1, headYaw: 0.12, reaching: 1 });
const FACING = pose({ heading: -1.38, fit: [3.3, 3.35], centre: [0.9, 1.5, 0] });
const LEAVING = pose({ heading: 1.42, fit: [3.2, 3.2], centre: [-0.2, 1.5, 0], ears: -0.3 });

/* In the walkthrough it steps up to a board to use it, and keeps out of the way to let the teacher. */
const CARRYING = pose({ heading: -0.06, fit: [4.5, 3.35], reaching: 1, ears: 0.2 });
const WATCHING = pose({ heading: -0.34, reaching: 1, ears: -0.25 });
const WAITING = pose({ heading: -0.82, reaching: 1, ears: -0.35, headPitch: -0.04 });
const GIVING = pose({ heading: -0.62, reaching: 1, ears: -0.3 });
const CLOSER = 0.06;
const inApp = (time: number, slide: number, held: Pose): Act => ({ scene: "walkthrough", at: time / SCREENS, stand: "walkthrough", slide, pose: held });

export const ACTS: Act[] = [
  { scene: "hero", at: 0, stand: "hero", pose: HERO },
  { scene: "interrupted", enter: 0.12, stand: "hero", pose: HERO },
  { scene: "interrupted", enter: 0.95, stand: "crossing", slide: 1, pose: SIDE },
  { scene: "interrupted", at: 0, stand: "crossing", slide: -1, cut: true, pose: SIDE },
  { scene: "interrupted", at: 0.56, stand: "crossing", slide: -1, pose: { ...SIDE, headPitch: -0.16, ears: 0.6 } },
  { scene: "interrupted", at: 0.94, stand: "crossing", slide: 1, pose: { ...SIDE, headPitch: -0.16, ears: 0.6 } },
  { scene: "feed", enter: 0.1, stand: "feed", slide: -1, cut: true, pose: SIDE },
  { scene: "feed", enter: 0.8, stand: "feed", pose: LISTENING },
  { scene: "feed", at: 1, stand: "feed", pose: LISTENING },
  { scene: "hide", at: 0.04, stand: "hide", pose: UP_CLOSE, narrow: NEARER },
  { scene: "hide", at: 0.86, stand: "hide", pose: { ...UP_CLOSE, fit: [2.2, 1.28] }, narrow: { ...NEARER, fit: [1.12, 1.12] } },
  { scene: "trace", enter: 0.98, stand: "trace", pose: SIDE },
  { scene: "trace", at: 1, stand: "trace", pose: SIDE },
  { scene: "ask", enter: 0.85, stand: "ask", pose: ASKED },
  { scene: "ask", at: 1, stand: "ask", pose: ASKED },
  { scene: "walkthrough", enter: 0.5, stand: "ask", slide: 1, pose: SIDE },
  { scene: "walkthrough", enter: 0.52, stand: "walkthrough", slide: -1, cut: true, pose: CARRYING },
  { scene: "walkthrough", enter: 0.9, stand: "walkthrough", pose: CARRYING },
  inApp(SCRIPT.typing[0], 0, WATCHING),
  inApp(SCRIPT.typing[1], 0, WATCHING),
  inApp(SCRIPT.takeCard[0] - 0.08, CLOSER, CARRYING),
  inApp(SCRIPT.toReview[0], CLOSER, CARRYING),
  inApp(SCRIPT.toReview[0] + 0.4, 0, CARRYING),
  inApp(SCRIPT.toReview[1] - 0.1, 0, CARRYING),
  inApp(SCRIPT.giveCard[1], CLOSER, CARRYING),
  inApp(SCRIPT.filed + 0.14, CLOSER, WAITING),
  inApp(SCRIPT.approved + 0.02, CLOSER, WAITING),
  inApp(SCRIPT.takeCardBack[0], CLOSER, CARRYING),
  inApp(SCRIPT.toTimeline[0] + 0.02, CLOSER, CARRYING),
  inApp(SCRIPT.toTimeline[0] + 0.4, 0, CARRYING),
  inApp(SCRIPT.toTimeline[1] - 0.1, 0, CARRYING),
  inApp(SCRIPT.hangCard[1], CLOSER, CARRYING),
  inApp(SCRIPT.later[1], 0, WATCHING),
  inApp(SCRIPT.filtered, 0, WATCHING),
  inApp(SCRIPT.takeTag[0], CLOSER, CARRYING),
  inApp(SCRIPT.toExplore[0] + 0.02, CLOSER, CARRYING),
  inApp(SCRIPT.toExplore[0] + 0.4, 0, CARRYING),
  inApp(SCRIPT.toExplore[1] - 0.1, 0, CARRYING),
  inApp(SCRIPT.giveTag[1], CLOSER, CARRYING),
  inApp(SCRIPT.narrowed, CLOSER, WATCHING),
  inApp(SCRIPT.printed[0], CLOSER, CARRYING),
  inApp(SCRIPT.toReport[0] + 0.02, CLOSER, CARRYING),
  inApp(SCRIPT.toReport[0] + 0.4, 0, CARRYING),
  inApp(SCRIPT.toReport[1] - 0.1, 0, CARRYING),
  inApp(SCRIPT.givePage[1], 0, GIVING),
  inApp(SCREENS, 0, GIVING),
  { scene: "nods", enter: 0.85, stand: "nods", pose: FACING },
  { scene: "nods", at: 1, stand: "nods", pose: FACING },
  { scene: "end", enter: 0.8, stand: "end", pose: LEAVING },
  { scene: "end", at: 1, stand: "end", pose: { ...LEAVING, fit: [3.9, 3.9] } },
];

export function blend(a: Pose, b: Pose, t: number): Pose {
  const out = { ...a };
  for (const key of Object.keys(a) as (keyof Pose)[]) {
    const [from, to] = [a[key], b[key]];
    if (Array.isArray(from)) {
      Object.assign(out, { [key]: from.map((value, i) => mix(value, (to as number[])[i], t)) });
    } else {
      Object.assign(out, { [key]: mix(from as number, to as number, t) });
    }
  }
  return out;
}
