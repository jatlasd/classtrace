import type { Vec3 } from "./rig";

/** How the elephant holds itself in a scene. Blended between scenes as the page scrolls. */
export type Pose = {
  /** Which way it faces: 0 is right, negative turns toward the reader. */
  heading: number;
  /** How many of the elephant's own units must fit in its stand. */
  fit: [number, number];
  /** The point of the elephant that sits mid-stand. Height only counts when it is not grounded. */
  centre: Vec3;
  /** 1 stands on the bottom edge of the stand, 0 hangs from `centre`. */
  grounded: number;
  /** How keen it is to touch the pointer, or whatever the scene offers. */
  reaching: number;
  headYaw: number;
  headPitch: number;
  trumpet: number;
  ears: number;
  /** Fades every note that is not highlighted. */
  hush: number;
  /** Shows the patch kept for the visitor's note even while it is blank. */
  patch: number;
};

export type Gesture = "nod" | "shake" | "cheer" | "flick";

export type Placement = {
  /** Where the middle of the elephant and the ground under it are, in CSS pixels. */
  x: number;
  ground: number;
  /** CSS pixels per elephant unit. */
  scale: number;
};

export type StageFrame = {
  delta: number;
  width: number;
  height: number;
  /** Motion is off: settle at once. */
  still: boolean;
  elephant: Placement;
};

/** A point on screen in CSS pixels, or null while there is nothing to reach for. */
export type Offer = () => {
  x: number;
  y: number;
  /** Something to watch, not to touch. */
  look?: boolean;
  /** How far in front of the elephant's middle it is, in its own units. */
  depth?: number;
} | null;

type Subscriber = (frame: StageFrame) => void;
const subscribers = new Set<Subscriber>();

/** Places in HIDE_NOTES, and whether the visitor's own note is among them. */
type Lit = { notes: readonly number[]; label: boolean };
const REMEMBERED: Lit = { notes: [], label: true };

/** What the scenes ask of the elephant. Written by scenes, read once a frame. */
export const stage = {
  gesture: null as { kind: Gesture; at: number } | null,
  /** Things to reach for instead of the pointer. The first with an answer wins. */
  offers: new Set<Offer>(),
  /** What is highlighted on its side. The scene in the middle of the screen says so every frame. */
  lit: REMEMBERED,
  /** The visitor's note, and when it starts being written. */
  label: { text: null as string | null, at: 0 },
  /** Ground that has passed under it while the page held it in place, in its own units. */
  distance: 0,
  /** Where a point on the elephant is on screen, once it is drawn. */
  locate: null as ((part: "trunk" | "patch") => { x: number; y: number }) | null,
  /** Asks for a frame even when nothing is moving. */
  wake: () => {},
};

export function gesture(kind: Gesture) {
  stage.gesture = { kind, at: performance.now() };
  stage.wake();
}

export function onStageFrame(subscriber: Subscriber) {
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
  };
}

export function holdOut(offer: Offer) {
  stage.offers.add(offer);
  return () => {
    stage.offers.delete(offer);
  };
}

export function runStageFrame(frame: StageFrame) {
  stage.lit = REMEMBERED;
  for (const subscriber of subscribers) subscriber(frame);
}

/** Whether a section is the one being looked at. */
export function isCurrent({ top, bottom }: DOMRect, viewport: number) {
  return top < viewport / 2 && bottom >= viewport / 2;
}

/** Progress through a tall section while its pinned content is on screen. */
export function pinnedProgress(section: HTMLElement, viewport: number) {
  const { top, height } = section.getBoundingClientRect();
  return height > viewport ? Math.min(1, Math.max(0, -top / (height - viewport))) : 0;
}
