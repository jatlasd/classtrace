import { ASK, SCREENS } from "../ask-script";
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
  /** Only for wide screens, or only for narrow ones. */
  wide?: boolean;
};

const HERO = pose({ heading: -0.5, reaching: 1 });
const SIDE = pose({ heading: 0, fit: [5.2, 3.3] });
const CLEARING = { ...SIDE, headPitch: -0.16, ears: 0.6 };
const LISTENING = pose({ heading: -0.3, reaching: 1, headPitch: -0.08 });
const UP_CLOSE = pose({ heading: -0.02, fit: [2.5, 1.45], centre: [0.17, 1.64, 0.8], grounded: 0, patch: 1, ears: -0.9 });
const NEARER: Partial<Pose> = { fit: [1.26, 1.26], centre: [0.16, 1.62, 0.8] };
/* The other notes are read off its side from front to back. */
const READ_FROM: Partial<Pose> = { fit: [2.9, 1.7], centre: [-0.3, 1.7, 0.8] };
const READ_TO: Partial<Pose> = { fit: [2.9, 1.7], centre: [-0.6, 1.7, 0.8] };
const ASKED = pose({ heading: -2.72, headYaw: 0.12, reaching: 1 });
const ANSWERING = { ...ASKED, hush: 1 };
const FACING = pose({ heading: -1.38, fit: [3.3, 3.35], centre: [0.9, 1.5, 0] });
const LEAVING = pose({ heading: 1.42, fit: [3.2, 3.2], centre: [-0.2, 1.5, 0], ears: -0.3 });
/** Its place in the question scene, by the time in ask-script.ts. */
const whenAsked = (time: number, slide: number, held: Pose, narrow?: Partial<Pose>): Act =>
  ({ scene: "ask", at: time / SCREENS, stand: "ask", slide, pose: held, narrow });
/* On a phone it makes room for the page. */
const SMALLER: Partial<Pose> = { fit: [5.9, 4.4] };

export const ACTS: Act[] = [
  { scene: "hero", at: 0, stand: "hero", pose: HERO },
  { scene: "interrupted", enter: 0.12, stand: "hero", pose: HERO },
  { scene: "interrupted", enter: 0.95, stand: "crossing", slide: 1, pose: SIDE },
  { scene: "interrupted", at: 0, stand: "crossing", slide: -1, cut: true, pose: SIDE },
  { scene: "interrupted", at: 0.52, stand: "crossing", slide: -1, pose: CLEARING },
  { scene: "interrupted", at: 0.82, stand: "crossing", slide: 1, pose: CLEARING },
  { scene: "feed", enter: 0.1, stand: "feed", slide: -1, cut: true, pose: SIDE },
  { scene: "feed", enter: 0.8, stand: "feed", pose: LISTENING },
  /* On a phone the words push it off the screen, so it comes back for the approval. */
  { scene: "feed", at: 0.18, stand: "feed", pose: LISTENING, wide: false },
  { scene: "feed", at: 0.46, stand: "feed", slide: 1, pose: SIDE, wide: false },
  { scene: "feed", at: 0.5, stand: "approve", slide: -1, cut: true, pose: SIDE, wide: false },
  { scene: "feed", at: 0.86, stand: "approve", pose: LISTENING, wide: false },
  { scene: "feed", at: 1, stand: "approve", pose: LISTENING, wide: false },
  /* It lets the visitor read what became of their note before it comes closer. */
  { scene: "hide", enter: 0.25, stand: "feed", pose: LISTENING, wide: true },
  { scene: "hide", at: 0.04, stand: "hide", pose: UP_CLOSE, narrow: NEARER },
  { scene: "hide", at: 0.3, stand: "hide", pose: UP_CLOSE, narrow: NEARER },
  { scene: "hide", at: 0.42, stand: "hide", pose: { ...UP_CLOSE, ...READ_FROM } },
  { scene: "hide", at: 0.96, stand: "hide", pose: { ...UP_CLOSE, ...READ_TO } },
  { scene: "trace", enter: 0.98, stand: "trace", pose: SIDE },
  { scene: "trace", at: 1, stand: "trace", pose: SIDE },
  { scene: "ask", enter: 0.85, stand: "ask", pose: ASKED },
  whenAsked(ASK.student - 0.06, 0, ASKED),
  whenAsked(ASK.student + 0.04, 0, ANSWERING),
  whenAsked(ASK.printed[0], 0, ANSWERING),
  whenAsked(ASK.takePage[0], -0.06, ANSWERING),
  whenAsked(ASK.takePage[1], -0.06, ANSWERING),
  whenAsked(ASK.givePage[1], 0.15, ANSWERING, SMALLER),
  whenAsked(SCREENS, 0.15, ANSWERING, SMALLER),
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
