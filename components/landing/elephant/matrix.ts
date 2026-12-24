import type { Vec3 } from "./rig";

/** A rotation and a move, stored as three rows of four. */
export type Frame = Float32Array;

export const identity = (): Frame => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);

export function multiply(out: Frame, a: Frame, b: Frame) {
  for (let row = 0; row < 3; row++) {
    const [x, y, z, w] = [a[row * 4], a[row * 4 + 1], a[row * 4 + 2], a[row * 4 + 3]];
    out[row * 4] = x * b[0] + y * b[4] + z * b[8];
    out[row * 4 + 1] = x * b[1] + y * b[5] + z * b[9];
    out[row * 4 + 2] = x * b[2] + y * b[6] + z * b[10];
    out[row * 4 + 3] = x * b[3] + y * b[7] + z * b[11] + w;
  }
  return out;
}

/** Turn left (yaw), then nose up (pitch), then lean (roll), then move. */
export function place(out: Frame, at: Vec3, yaw = 0, pitch = 0, roll = 0) {
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
  out[0] = cy * cp;
  out[1] = -cy * sp * cr + sy * sr;
  out[2] = cy * sp * sr + sy * cr;
  out[3] = at[0];
  out[4] = sp;
  out[5] = cp * cr;
  out[6] = -cp * sr;
  out[7] = at[1];
  out[8] = -sy * cp;
  out[9] = sy * sp * cr + cy * sr;
  out[10] = -sy * sp * sr + cy * cr;
  out[11] = at[2];
  return out;
}

export function apply(frame: Frame, p: Vec3): Vec3 {
  return [
    frame[0] * p[0] + frame[1] * p[1] + frame[2] * p[2] + frame[3],
    frame[4] * p[0] + frame[5] * p[1] + frame[6] * p[2] + frame[7],
    frame[8] * p[0] + frame[9] * p[1] + frame[10] * p[2] + frame[11],
  ];
}

/** Undoes a rotation and a move. The frame must not scale. */
export function unapply(frame: Frame, p: Vec3): Vec3 {
  const [x, y, z] = [p[0] - frame[3], p[1] - frame[7], p[2] - frame[11]];
  return [
    frame[0] * x + frame[4] * y + frame[8] * z,
    frame[1] * x + frame[5] * y + frame[9] * z,
    frame[2] * x + frame[6] * y + frame[10] * z,
  ];
}

/** Lays a limb that rests straight down between two points, stretching it to fit. */
export function span(out: Frame, from: Vec3, to: Vec3, restLength: number) {
  const reach = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const up = [(from[0] - to[0]) / reach, (from[1] - to[1]) / reach, (from[2] - to[2]) / reach];
  const stretch = reach / restLength;
  // Smallest rotation that carries +y to `up`.
  const k = 1 / (1 + up[1]);
  out[0] = 1 - up[0] * up[0] * k;
  out[1] = up[0] * stretch;
  out[2] = -up[0] * up[2] * k;
  out[3] = from[0];
  out[4] = -up[0];
  out[5] = up[1] * stretch;
  out[6] = -up[2];
  out[7] = from[1];
  out[8] = -up[0] * up[2] * k;
  out[9] = up[2] * stretch;
  out[10] = 1 - up[2] * up[2] * k;
  out[11] = from[2];
  return out;
}

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function ease(from: number, to: number, value: number) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}
