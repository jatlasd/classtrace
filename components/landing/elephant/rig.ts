/**
 * The elephant's skeleton at rest. It faces +x, y is up, and +z is its right
 * side. scripts/bake-elephant.mjs skins the mesh to these joints, so rebake
 * after moving one.
 */
export type Vec3 = [number, number, number];
export type Joint = { name: string; parent: number; at: Vec3 };

export const TRUNK_PATH: Vec3[] = [
  [2.02, 2.1, 0],
  [2.36, 1.9, 0],
  [2.55, 1.62, 0],
  [2.64, 1.32, 0],
  [2.68, 1.02, 0],
  [2.72, 0.75, 0],
  [2.82, 0.52, 0],
  [3.0, 0.38, 0],
  [3.2, 0.4, 0],
];

export const TAIL_PATH: Vec3[] = [
  [-1.38, 2.0, 0],
  [-1.62, 1.72, 0],
  [-1.7, 1.38, 0],
  [-1.72, 1.02, 0],
];

export const LEG = { upper: 1.12, knee: 0.56 } as const;
export const LEGS: { name: string; x: number; z: number; front: boolean }[] = [
  { name: "foreRight", x: 0.66, z: 0.47, front: true },
  { name: "foreLeft", x: 0.66, z: -0.47, front: true },
  { name: "hindRight", x: -0.76, z: 0.47, front: false },
  { name: "hindLeft", x: -0.76, z: -0.47, front: false },
];

export const EAR = { hinge: [1.38, 2.3, 0.6] as Vec3, flare: 0.74, reach: 1.24 };

export const HIPS = 0;
export const CHEST = 1;
export const HEAD = 2;
export const TRUNK = 3;
export const TRUNK_JOINTS = TRUNK_PATH.length - 1;
export const EARS = TRUNK + TRUNK_JOINTS;
export const LEGS_START = EARS + 4;
/** Each leg is thigh, shin, foot. */
export const LEG_JOINTS = 3;
export const TAIL = LEGS_START + LEGS.length * LEG_JOINTS;

export const JOINTS: Joint[] = [
  { name: "hips", parent: -1, at: [-0.55, 1.7, 0] },
  { name: "chest", parent: HIPS, at: [0.35, 1.7, 0] },
  { name: "head", parent: CHEST, at: [1.2, 2.05, 0] },
  ...TRUNK_PATH.slice(0, -1).map((at, index) => ({
    name: `trunk${index}`,
    parent: index ? TRUNK + index - 1 : HEAD,
    at,
  })),
  ...[1, -1].flatMap((side, index) => [
    {
      name: `ear${index}`,
      parent: HEAD,
      at: [EAR.hinge[0], EAR.hinge[1], EAR.hinge[2] * side] as Vec3,
    },
    {
      name: `earTip${index}`,
      parent: EARS + index * 2,
      at: [
        EAR.hinge[0] - Math.cos(EAR.flare) * EAR.reach * 0.5,
        EAR.hinge[1],
        (EAR.hinge[2] + Math.sin(EAR.flare) * EAR.reach * 0.5) * side,
      ] as Vec3,
    },
  ]),
  ...LEGS.flatMap((leg, index) => [
    {
      name: leg.name,
      parent: leg.front ? CHEST : HIPS,
      at: [leg.x, LEG.upper, leg.z] as Vec3,
    },
    {
      name: `${leg.name}Knee`,
      parent: LEGS_START + index * LEG_JOINTS,
      at: [leg.x, LEG.knee, leg.z] as Vec3,
    },
    {
      name: `${leg.name}Foot`,
      parent: LEGS_START + index * LEG_JOINTS + 1,
      at: [leg.x, 0, leg.z] as Vec3,
    },
  ]),
  ...TAIL_PATH.slice(0, -1).map((at, index) => ({
    name: `tail${index}`,
    parent: index ? TAIL + index - 1 : HIPS,
    at,
  })),
];

/** Sphere centres and radius; the bake prints where the hide is. */
export const EYE = { at: [2.02, 2.27, 0.585] as Vec3, radius: 0.105 };
