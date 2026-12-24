import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { ElephantBody, standing } from "./body";
import { JOINTS, LEGS, LEGS_START, LEG_JOINTS, type Vec3 } from "./rig";

const settled = (changes: Partial<ReturnType<typeof standing>>) => {
  const body = new ElephantBody();
  body.step({ ...standing(), ...changes }, 0, 0, true);
  return body;
};

describe("landing elephant", () => {
  it("ships a mesh baked for the current skeleton", () => {
    const mesh = gunzipSync(readFileSync(new URL("./elephant.bin", import.meta.url)));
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

  it.each<[string, Vec3]>([
    ["up high", [3.3, 2.9, 0.4]],
    ["down low", [3.1, 0.5, 0.2]],
  ])("reaches %s with its trunk", (_, reach) => {
    const tip = settled({ reach, reaching: 1 }).trunkTip();
    expect(Math.hypot(tip[0] - reach[0], tip[1] - reach[1], tip[2] - reach[2])).toBeLessThan(0.35);
  });
});
