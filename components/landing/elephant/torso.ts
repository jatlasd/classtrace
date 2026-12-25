import type { Vec3 } from "./rig";

/** Distance between two soft shapes, melted together where they are within `k` of each other. */
export function join(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

export function ball(p: Vec3, c: Vec3, r: Vec3) {
  const [x, y, z] = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]];
  const k0 = Math.hypot(x, y, z);
  const k1 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  return k0 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}

/**
 * How far a point is from the elephant's resting body, without head or legs.
 * scripts/bake-elephant.mjs sculpts the hide from it, and the ears rest on it.
 */
export function torso(p: Vec3) {
  let d = ball(p, [-0.18, 1.72, 0], [1.24, 0.98, 0.9]);
  d = join(d, ball(p, [0.62, 1.86, 0], [0.72, 0.84, 0.74]), 0.3);
  return join(d, ball(p, [-0.86, 1.68, 0], [0.62, 0.8, 0.78]), 0.3);
}
