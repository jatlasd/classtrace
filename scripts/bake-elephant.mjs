/**
 * Sculpts the landing page elephant out of soft shapes and writes the skinned
 * mesh that components/landing/elephant reads, gzipped.
 *
 *   node scripts/bake-elephant.mjs
 */
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import {
  CHEST, EAR, EARS, HEAD, HIPS, JOINTS, LEG, LEGS, LEGS_START, LEG_JOINTS,
  TAIL, TAIL_PATH, TRUNK, TRUNK_PATH, EYE,
} from "../components/landing/elephant/rig.ts";

const OUT = new URL("../components/landing/elephant/elephant.bin", import.meta.url);
const CELL = 0.06;

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function join(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}
function ball(p, c, r) {
  const [x, y, z] = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]];
  const k0 = Math.hypot(x, y, z);
  const k1 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  return k0 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}
/** Distance to a tapering tube, and how far along it the nearest point is. */
function tube(p, path, radii) {
  let best = Infinity;
  let along = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const ab = b.map((v, k) => v - a[k]);
    const ap = p.map((v, k) => v - a[k]);
    const t = clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2));
    const d = Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t) - mix(radii[i], radii[i + 1], t);
    if (d < best) [best, along] = [d, i + t];
  }
  return [best, along];
}
/** Smooth curve through the joints, so the trunk has no corners. */
function spline(points, radii, steps) {
  const path = [];
  const widths = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [p0, p1, p2, p3] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      path.push(p1.map((_, k) =>
        0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3)));
      widths.push(mix(radii[i], radii[i + 1], t));
    }
  }
  return [[...path, points.at(-1)], [...widths, radii.at(-1)]];
}

const STEPS = 4;
const [trunkPath, trunkRadii] = spline(TRUNK_PATH, [0.44, 0.36, 0.3, 0.26, 0.23, 0.205, 0.185, 0.165, 0.15], STEPS);
const [tailPath, tailRadii] = spline(TAIL_PATH, [0.1, 0.062, 0.05, 0.05], STEPS);

function bodyShape(p) {
  let d = ball(p, [-0.18, 1.72, 0], [1.24, 0.98, 0.9]);
  d = join(d, ball(p, [0.62, 1.86, 0], [0.72, 0.84, 0.74]), 0.3);
  return join(d, ball(p, [-0.86, 1.68, 0], [0.62, 0.8, 0.78]), 0.3);
}
function headShape(p) {
  const z = Math.abs(p[2]);
  const q = [p[0], p[1], z];
  let d = ball(p, [1.6, 2.22, 0], [0.74, 0.7, 0.68]);
  d = join(d, ball(q, [1.56, 2.6, 0.2], [0.46, 0.4, 0.36]), 0.24); // twin domes
  d = join(d, ball(q, [1.9, 1.94, 0.24], [0.38, 0.38, 0.34]), 0.24); // cheeks
  return join(d, ball(p, [1.96, 1.56, 0], [0.32, 0.2, 0.2]), 0.2); // lower lip
}
function legShape(p, leg) {
  const x = p[0] - leg.x;
  const z = p[2] - leg.z;
  const y = p[1];
  const radius = 0.335 + 0.06 * smooth(0.34, 0.0, y) + 0.1 * smooth(0.6, 1.2, y);
  const side = Math.hypot(x, z) - radius;
  const cap = Math.abs(y - 0.66) - 0.66;
  const round = 0.1;
  return Math.min(Math.max(side + round, cap + round), 0) + Math.hypot(Math.max(side + round, 0), Math.max(cap + round, 0)) - round;
}
const earBack = [-Math.cos(EAR.flare), 0, Math.sin(EAR.flare)];
const earFace = [Math.sin(EAR.flare), 0, Math.cos(EAR.flare)];
function earShape(p) {
  const q = [p[0] - EAR.hinge[0], p[1] - EAR.hinge[1], Math.abs(p[2]) - EAR.hinge[2]];
  const u = q[0] * earBack[0] + q[2] * earBack[2];
  const v = q[1];
  const n = q[0] * earFace[0] + q[2] * earFace[2];
  let flat = Math.hypot(u - 0.58, v - 0.2) - 0.66;
  flat = join(flat, Math.hypot(u - 0.46, v + 0.46) - 0.34, 0.45);
  flat = join(flat, Math.hypot(u - 0.02, v - 0.08) - 0.32, 0.2);
  const bend = 0.12 * u * u - 0.12 * smooth(0.7, 1.25, u) + 0.04 * Math.sin(v * 4.6 + 0.6) * smooth(0.25, 1.1, u);
  const thick = mix(0.1, 0.062, clamp(u));
  return [Math.hypot(Math.max(flat + thick, 0), (n - bend) * 0.96) - thick, u];
}
function tuft(p) {
  return ball(p, [-1.72, 0.92, 0], [0.095, 0.2, 0.095]);
}

function shape(p) {
  let d = join(bodyShape(p), headShape(p), 0.34);
  for (const leg of LEGS) d = join(d, legShape(p, leg), 0.2);
  d = join(d, tube(p, trunkPath, trunkRadii)[0], 0.16);
  d = join(d, Math.min(tube(p, tailPath, tailRadii)[0], tuft(p)), 0.07);
  return join(d, earShape(p)[0], 0.06);
}
function slope(p, e = 0.004) {
  const g = [0, 1, 2].map((k) => {
    const [a, b] = [[...p], [...p]];
    a[k] += e;
    b[k] -= e;
    return shape(a) - shape(b);
  });
  const length = Math.hypot(...g) || 1;
  return g.map((v) => v / length);
}

/* Naive surface nets, then two Newton steps onto the true surface. */
const low = [-1.95, -0.1, -1.55];
const size = [Math.ceil(5.5 / CELL), Math.ceil(3.35 / CELL), Math.ceil(3.1 / CELL)];
const at = (i, j, k) => i + size[0] * (j + size[1] * k);
const field = new Float32Array(size[0] * size[1] * size[2]);
for (let k = 0; k < size[2]; k++)
  for (let j = 0; j < size[1]; j++)
    for (let i = 0; i < size[0]; i++)
      field[at(i, j, k)] = shape([low[0] + i * CELL, low[1] + j * CELL, low[2] + k * CELL]);

const corners = [...Array(8)].map((_, n) => [n & 1, (n >> 1) & 1, (n >> 2) & 1]);
const edges = [];
for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) if ([1, 2, 4].includes(a ^ b)) edges.push([a, b]);
const cellVertex = new Int32Array(field.length).fill(-1);
const points = [];
for (let k = 0; k + 1 < size[2]; k++)
  for (let j = 0; j + 1 < size[1]; j++)
    for (let i = 0; i + 1 < size[0]; i++) {
      const values = corners.map(([x, y, z]) => field[at(i + x, j + y, k + z)]);
      if (values.every((v) => v < 0) || values.every((v) => v >= 0)) continue;
      const sum = [0, 0, 0];
      let count = 0;
      for (const [a, b] of edges) {
        if (values[a] < 0 === values[b] < 0) continue;
        const t = values[a] / (values[a] - values[b]);
        for (let n = 0; n < 3; n++) sum[n] += mix(corners[a][n], corners[b][n], t);
        count++;
      }
      let p = sum.map((v, n) => low[n] + ([i, j, k][n] + v / count) * CELL);
      for (let pass = 0; pass < 2; pass++) {
        const d = shape(p);
        const n = slope(p);
        p = p.map((v, axis) => v - n[axis] * clamp(d, -CELL / 2, CELL / 2));
      }
      cellVertex[at(i, j, k)] = points.length;
      points.push(p);
    }
const triangles = [];
for (let k = 1; k + 1 < size[2]; k++)
  for (let j = 1; j + 1 < size[1]; j++)
    for (let i = 1; i + 1 < size[0]; i++) {
      const here = field[at(i, j, k)] < 0;
      for (const [axis, step] of [[0, [1, 0, 0]], [1, [0, 1, 0]], [2, [0, 0, 1]]]) {
        const there = field[at(i + step[0], j + step[1], k + step[2])] < 0;
        if (here === there) continue;
        const [u, v] = [[0, 1, 0], [0, 0, 1], [1, 0, 0]].map((_, n) => n).filter((n) => n !== axis);
        const cell = (du, dv) => {
          const c = [i, j, k];
          c[u] -= du;
          c[v] -= dv;
          return cellVertex[at(...c)];
        };
        const quad = [cell(0, 0), cell(1, 0), cell(1, 1), cell(0, 1)];
        if (here === (axis === 1)) quad.reverse();
        triangles.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
      }
    }

/* Shading rays read the sampled field, which is far cheaper than the shapes. */
function sampled(p) {
  const g = p.map((v, n) => clamp((v - low[n]) / CELL, 0, size[n] - 1.001));
  const [i, j, k] = g.map(Math.floor);
  const [x, y, z] = [g[0] - i, g[1] - j, g[2] - k];
  const row = (dj, dk) => mix(field[at(i, j + dj, k + dk)], field[at(i + 1, j + dj, k + dk)], x);
  return mix(mix(row(0, 0), row(1, 0), y), mix(row(0, 1), row(1, 1), y), z);
}

/* How much open sky each point can see. */
const sky = [...Array(56)].map((_, i, all) => {
  const y = 1 - (2 * (i + 0.5)) / all.length;
  const a = i * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
function openness(p, n) {
  let [open, total] = [0, 0];
  for (const ray of sky) {
    const facing = ray[0] * n[0] + ray[1] * n[1] + ray[2] * n[2];
    if (facing <= 0.05) continue;
    total += facing;
    let t = 0.05;
    let clear = 1;
    while (t < 1.5) {
      const d = sampled([p[0] + ray[0] * t, p[1] + ray[1] * t, p[2] + ray[2] * t]);
      if (d < 0.004) {
        clear = smooth(0.1, 1.5, t) * 0.6;
        break;
      }
      t += Math.max(d * 0.9, 0.03);
    }
    open += facing * clear;
  }
  return open / total;
}

function weigh(p) {
  const shares = new Map();
  const add = (joint, amount) => shares.set(joint, (shares.get(joint) ?? 0) + amount);
  const groups = [];
  groups.push([bodyShape(p) + 0.02, (w) => {
    const front = smooth(-0.55, 0.55, p[0]);
    add(HIPS, w * (1 - front));
    add(CHEST, w * front);
  }]);
  groups.push([headShape(p), (w) => add(HEAD, w)]);
  const [trunk, along] = tube(p, trunkPath, trunkRadii);
  groups.push([trunk + 0.1 * smooth(1.1, 0.0, along / STEPS), (w) => {
    const s = clamp(along / STEPS - 0.5, 0, TRUNK_PATH.length - 2);
    const joint = Math.min(Math.floor(s), TRUNK_PATH.length - 3);
    add(TRUNK + joint, w * (1 - (s - joint)));
    add(TRUNK + joint + 1, w * (s - joint));
  }]);
  LEGS.forEach((leg, index) => {
    if (Math.sign(p[2]) !== Math.sign(leg.z)) return;
    groups.push([legShape(p, leg) + 0.22 * smooth(0.85, 1.5, p[1]), (w) => {
      const shin = smooth(LEG.knee + 0.2, LEG.knee - 0.2, p[1]);
      const foot = smooth(0.34, 0.12, p[1]);
      const joint = LEGS_START + index * LEG_JOINTS;
      add(joint, w * (1 - shin));
      add(joint + 1, w * shin * (1 - foot));
      add(joint + 2, w * shin * foot);
    }]);
  });
  const [tail, tailAlong] = tube(p, tailPath, tailRadii);
  groups.push([Math.min(tail, tuft(p)), (w) => {
    const s = clamp(tailAlong / STEPS - 0.4, 0, 2);
    const joint = Math.min(Math.floor(s), 1);
    add(TAIL + joint, w * (1 - (s - joint)));
    add(TAIL + joint + 1, w * (s - joint));
  }]);
  const [ear, reach] = earShape(p);
  groups.push([ear + 0.12 * smooth(0.12, -0.15, reach), (w) => {
    const base = EARS + (p[2] > 0 ? 0 : 2);
    const tip = smooth(0.25, 0.85, reach);
    add(base, w * (1 - tip));
    add(base + 1, w * tip);
  }]);
  const nearest = Math.min(...groups.map(([d]) => d));
  for (const [d, share] of groups) {
    const w = Math.exp(-(d - nearest) / 0.045);
    if (w > 0.01) share(w);
  }
  const top = [...shares].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = top.reduce((sum, [, w]) => sum + w, 0);
  const bytes = top.map(([, w]) => Math.round((w / total) * 255));
  bytes[0] += 255 - bytes.reduce((a, b) => a + b, 0);
  return top.map(([joint], i) => [joint, bytes[i]]);
}

const STRIDE = 20;
const buffer = new ArrayBuffer(16 + points.length * STRIDE + triangles.length * 2);
const view = new DataView(buffer);
[0x454c4550, points.length, triangles.length, JOINTS.length].forEach((v, i) => view.setUint32(i * 4, v, true));
points.forEach((p, index) => {
  const offset = 16 + index * STRIDE;
  const n = slope(p);
  p.forEach((v, i) => view.setInt16(offset + i * 2, Math.round(v * 8192), true));
  view.setInt16(offset + 6, Math.round(openness(p, n) * 32767), true);
  n.forEach((v, i) => view.setInt8(offset + 8 + i, Math.round(v * 127)));
  const [ear] = earShape(p);
  view.setInt8(offset + 11, ear < 0.02 && ear < headShape(p) ? 127 : 0);
  weigh(p).forEach(([joint, w], i) => {
    view.setUint8(offset + 12 + i, joint);
    view.setUint8(offset + 16 + i, w);
  });
});
triangles.forEach((v, i) => view.setUint16(16 + points.length * STRIDE + i * 2, v, true));
const packed = gzipSync(new Uint8Array(buffer), { level: 9 });
writeFileSync(OUT, packed);
console.log(`${points.length} points, ${triangles.length / 3} triangles, ${(packed.byteLength / 1024).toFixed(0)} KB, eye sits ${shape(EYE.at).toFixed(3)} from the hide`);
