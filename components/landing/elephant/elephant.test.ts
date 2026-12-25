import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { CYCLE, ElephantBody, standing, TROT } from "./body";
import { CHEST, EAR, JOINTS, LEGS, LEGS_START, LEG_JOINTS, type Vec3 } from "./rig";
import { torso } from "./torso";

const settled = (changes: Partial<ReturnType<typeof standing>>) => {
  const body = new ElephantBody();
  body.step({ ...standing(), ...changes }, 0, 0, true);
  return body;
};

const mesh = gunzipSync(readFileSync(new URL("./elephant.bin", import.meta.url)));

/** Every point of the ears beyond where they join the head, with the joints that carry it. */
const earPoints = Array.from({ length: mesh.readUInt32LE(4) }, (_, i) => 16 + i * 20)
  .filter((at) => mesh.readInt8(at + 11) > 0)
  .map((at) => ({
    rest: [0, 2, 4].map((axis) => mesh.readInt16LE(at + axis) / 8192) as Vec3,
    joints: [0, 1, 2, 3].map((i) => ({ joint: mesh[at + 12 + i], share: mesh[at + 16 + i] / 255 })),
  }))
  .filter(({ rest: [x, , z] }) => (EAR.hinge[0] - x) * Math.cos(EAR.flare) + (Math.abs(z) - EAR.hinge[2]) * Math.sin(EAR.flare) > 0.35);

/** How far the ears are from the shoulder where they come closest. Below zero they are inside it. */
function earRoom(body: ElephantBody) {
  const row = (i: number, [x, y, z]: Vec3) => body.skin[i] * x + body.skin[i + 1] * y + body.skin[i + 2] * z + body.skin[i + 3];
  const chest = body.skin.subarray(CHEST * 12, CHEST * 12 + 12);
  return Math.min(...earPoints.map(({ rest, joints }) => {
    const [x, y, z] = [0, 4, 8].map((offset) =>
      joints.reduce((sum, { joint, share }) => sum + row(joint * 12 + offset, rest) * share, 0));
    const [dx, dy, dz] = [x - chest[3], y - chest[7], z - chest[11]];
    return torso([0, 1, 2].map((i) => chest[i] * dx + chest[i + 4] * dy + chest[i + 8] * dz) as Vec3);
  }));
}

describe("landing elephant", () => {
  it("ships a mesh baked for the current skeleton", () => {
    const [, points, corners, joints] = [0, 4, 8, 12].map((at) => mesh.readUInt32LE(at));
    expect(joints).toBe(JOINTS.length);
    expect(mesh.length).toBe(16 + points * 20 + corners * 2);
    expect(points).toBeLessThan(65536);
  });

  it("stands with all four feet on the ground", () => {
    const body = settled({ heading: -0.5 });
    LEGS.forEach(({ x, z }, leg) => {
      const foot = body.find(LEGS_START + leg * LEG_JOINTS + 2, [x, 0, z]);
      expect(foot[1]).toBeCloseTo(0, 5);
    });
  });

  it.each([0, 0.2, 0.45, 0.7, 0.95])("keeps weight on at least two feet mid-walk (%f)", (steps) => {
    const body = settled({ walking: 1, steps });
    const heights = LEGS.map(({ x, z }, leg) => body.find(LEGS_START + leg * LEG_JOINTS + 2, [x, 0, z])[1]);
    expect(heights.filter((height) => height < 0.001).length).toBeGreaterThanOrEqual(2);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
  });

  it.each([[0, CYCLE], [1, CYCLE * (1 + TROT)]])("plants its feet while the ground goes by (hurry %i)", (hurry, cycle) => {
    const planted = [0.45, 0.55].map((steps) => settled({ walking: 1, hurry, steps }));
    const feet = LEGS.flatMap((leg, index) => {
      const [a, b] = planted.map((body) => body.find(LEGS_START + index * LEG_JOINTS + 2, [leg.x, 0, leg.z]));
      return a[1] < 0.001 && b[1] < 0.001 ? [a[0] - b[0]] : [];
    });
    expect(feet.length).toBeGreaterThanOrEqual(1);
    for (const slid of feet) expect(slid).toBeCloseTo(cycle * 0.1, 2);
  });

  it.each<[string, Vec3]>([
    ["up high", [3.3, 2.9, 0.4]],
    ["down low", [3.1, 0.5, 0.2]],
  ])("reaches %s with its trunk", (_, reach) => {
    const tip = settled({ reach, reaching: 1 }).trunkTip();
    expect(Math.hypot(tip[0] - reach[0], tip[1] - reach[1], tip[2] - reach[2])).toBeLessThan(0.35);
  });

  it.each([
    ["at rest", {}],
    ["looking over its right shoulder", { headYaw: -0.62 }],
    ["looking over its left shoulder", { headYaw: 0.62 }],
    ["looking round and down at somebody typing", { heading: -0.3, headYaw: -0.6, headPitch: -0.34 }],
    ["with its ears flat back", { ears: 1, headYaw: -0.4 }],
    ["trumpeting mid-turn", { trumpet: 1, headYaw: -0.5, headPitch: 0.3, ears: -1.4 }],
    ["walking with its head turned", { walking: 1, steps: 0.4, headYaw: -0.5 }],
  ])("keeps its ears out of its shoulders %s", (_, changes) => {
    expect(earRoom(settled(changes))).toBeGreaterThan(0);
  });

  it("keeps its ears out of its shoulders all through a shake and a flap", () => {
    const body = new ElephantBody();
    const ask = standing();
    body.flick();
    const rooms = Array.from({ length: 240 }, (_, i) => {
      ask.headYaw = Math.sin((i / 60) * 11.5) * 0.85;
      body.step(ask, i / 60, 1 / 60, false);
      return i % 4 ? 1 : earRoom(body);
    });
    expect(Math.min(...rooms)).toBeGreaterThan(0);
  });
});
