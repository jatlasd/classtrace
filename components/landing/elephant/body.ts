import { apply, clamp, ease, identity, mix, multiply, place, span, unapply } from "./matrix";
import {
  CHEST, EAR, EARS, HEAD, HIPS, JOINTS, LEG, LEGS, LEGS_START, LEG_JOINTS,
  TAIL, TRUNK, TRUNK_JOINTS, TRUNK_PATH, type Vec3,
} from "./rig";
import { torso } from "./torso";

/** What the elephant has been asked to do. Everything is eased by springs. */
export type Performance = {
  /** Where it stands and which way it faces, in radians. 0 faces right. */
  x: number;
  z: number;
  heading: number;
  /** Walk cycles so far, and how much of the walk shows (0 stands still). */
  steps: number;
  walking: number;
  /** 0 walks and 1 trots, with longer strides and its ears streaming. */
  hurry: number;
  /** Head turn and lift, on top of whatever it is looking at. */
  headYaw: number;
  headPitch: number;
  /** Point to look at and to reach for with the trunk, with how much it wants to. */
  look: Vec3 | null;
  reach: Vec3 | null;
  reaching: number;
  /** 0 hangs, 1 is a full trumpet. */
  trumpet: number;
  /** Ears: 0 rests, 1 is flat back, negative fans out. */
  ears: number;
  /** 0 is awake and 1 has its eyes shut. */
  sleepy: number;
};

export const standing = (): Performance => ({
  x: 0, z: 0, heading: 0, steps: 0, walking: 0, hurry: 0, headYaw: 0, headPitch: 0,
  look: null, reach: null, reaching: 0, trumpet: 0, ears: 0, sleepy: 0,
});

/** Distance covered by one full walk cycle. */
const STRIDE = 0.6;
const STANCE = 0.66;
export const CYCLE = STRIDE / STANCE;
/** Walk cycles a second before it has to hurry, the most its legs can do, and how much longer its stride gets then. */
export const BRISK = 2.4;
export const FLAT_OUT = 6;
export const TROT = 0.6;
const FOOTFALLS = [0.25, 0.75, 0, 0.5];

const REST_ANGLES = TRUNK_PATH.slice(1).map((to, i) =>
  Math.atan2(to[1] - TRUNK_PATH[i][1], to[0] - TRUNK_PATH[i][0]),
);
const LENGTHS = TRUNK_PATH.slice(1).map((to, i) =>
  Math.hypot(to[0] - TRUNK_PATH[i][0], to[1] - TRUNK_PATH[i][1]),
);
const REACH = LENGTHS.reduce((sum, length) => sum + length, 0);
const degrees = (...values: number[]) => values.map((value) => (value * Math.PI) / 180);
const TRUMPET = degrees(8, 34, 58, 78, 92, 100, 84, 50);

/** Points round the back of the ear, which the shoulder stops: along it from the hinge, and up. */
const EAR_BACK = [
  [1.2, 0.2], [1.14, 0.52], [0.9, 0.76], [0.58, 0.84], [1.14, -0.12], [0.92, -0.36],
  [0.76, -0.62], [0.46, -0.78], [0.5, 0.2], [0.8, 0.3], [0.5, -0.4], [0.85, 0],
];
const EAR_GAP = 0.06;

class Spring {
  value: number;
  speed = 0;
  constructor(value = 0) {
    this.value = value;
  }
  step(target: number, stiffness: number, damping: number, delta: number) {
    this.speed += ((target - this.value) * stiffness - this.speed * damping) * delta;
    this.value += this.speed * delta;
    return this.value;
  }
}

export class ElephantBody {
  /** Skinning frames, three vec4 rows per joint, ready to upload. */
  readonly skin = new Float32Array(JOINTS.length * 12);
  readonly root = identity();
  private readonly world = JOINTS.map(identity);
  private readonly local = identity();
  private readonly bind = identity();
  private readonly trunkPitch = REST_ANGLES.map((angle) => new Spring(angle));
  private readonly trunkYaw = REST_ANGLES.map(() => new Spring());
  private readonly trunkSway = REST_ANGLES.map(() => new Spring());
  private readonly headYaw = new Spring();
  private readonly headPitch = new Spring();
  private readonly ears = [new Spring(), new Spring()];
  private readonly tail = new Spring();
  private nextFlap = 1.6;
  private flap = 9;
  private nextBlink = 2.2;
  private blink = 9;
  lid = 0;

  /** Asks for an ear flap or a blink right now. */
  flick() {
    this.flap = 0;
    this.blink = 0;
  }

  step(ask: Performance, time: number, seconds: number, still: boolean) {
    // Springs need small steps; a slow frame takes several.
    const passes = still ? 90 : Math.max(1, Math.ceil(seconds / 0.012));
    const delta = still ? 0.03 : seconds / passes;
    const clock = still ? 0.4 : time;
    if (!still) {
      this.flap += seconds;
      this.blink += seconds;
      this.nextFlap -= seconds;
      this.nextBlink -= seconds;
      if (this.nextFlap < 0) [this.flap, this.nextFlap] = [0, 2.6 + Math.random() * 4];
      if (this.nextBlink < 0) [this.blink, this.nextBlink] = [0, 1.8 + Math.random() * 3.6];
    }
    const walk = ask.walking;
    const phase = ask.steps * Math.PI * 2;
    const breath = Math.sin(clock * 1.5);

    place(this.root, [ask.x, 0, ask.z], ask.heading);
    const bob = -0.035 * walk + (0.024 + 0.03 * ask.hurry) * walk * Math.cos(phase * 2) + 0.008 * breath;
    place(this.world[HIPS], [JOINTS[HIPS].at[0], JOINTS[HIPS].at[1] + bob, 0],
      0.035 * walk * Math.sin(phase), 0.012 * walk * Math.sin(phase * 2) + 0.004 * breath,
      0.035 * walk * Math.cos(phase));
    this.attach(CHEST, -0.06 * walk * Math.sin(phase), 0.008 * breath, -0.02 * walk * Math.cos(phase));

    // Look: aim the forehead at the point, within what a neck can do.
    let [yaw, pitch] = [0, 0];
    if (ask.look) {
      const seen = unapply(this.root, ask.look);
      const [dx, dy, dz] = [seen[0] - 1.5, seen[1] - 2.2, seen[2]];
      yaw = clamp(Math.atan2(-dz, Math.max(dx, 0.4)), -0.62, 0.62);
      pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz) + 1), -0.26, 0.34);
    }
    const nod = 0.035 * walk * Math.sin(phase * 2 + 0.8) + 0.014 * Math.sin(clock * 1.5 - 0.7);
    for (let pass = 0; pass < passes; pass++) {
      this.headYaw.step(yaw + ask.headYaw, 46, 11, delta);
      this.headPitch.step(pitch + ask.headPitch, 52, 11, delta);
    }
    this.attach(HEAD, this.headYaw.value + 0.045 * walk * Math.sin(phase + 0.6), this.headPitch.value + nod, 0);

    this.poseTrunk(ask, clock, passes, delta, phase);
    this.poseEars(ask, passes, delta, phase);
    this.poseLegs(ask, phase);

    const swish = 0.32 * Math.sin(clock * 2.1) + 0.16 * Math.sin(clock * 3.7);
    for (let pass = 0; pass < passes; pass++) {
      this.tail.step(swish + 0.25 * walk * Math.sin(phase), 40, 5, delta);
    }
    for (let i = 0; i < 3; i++) {
      this.attach(TAIL + i, this.tail.value * 0.3, 0, this.tail.value * (0.5 + i * 0.32));
    }

    const shut = this.blink < 0.2 ? Math.sin((this.blink / 0.2) * Math.PI) : 0;
    this.lid = Math.max(still ? 0 : shut, ask.sleepy);

    JOINTS.forEach((joint, index) => {
      place(this.bind, [-joint.at[0], -joint.at[1], -joint.at[2]]);
      multiply(this.local, this.world[index], this.bind);
      multiply(this.bind, this.root, this.local);
      this.skin.set(this.bind, index * 12);
    });
  }

  /** Where a point on the resting elephant is now. */
  find(joint: number, rest: Vec3): Vec3 {
    const at = JOINTS[joint].at;
    return apply(this.root, apply(this.world[joint], [rest[0] - at[0], rest[1] - at[1], rest[2] - at[2]]));
  }

  trunkTip() {
    return this.find(TRUNK + TRUNK_JOINTS - 1, TRUNK_PATH[TRUNK_JOINTS]);
  }

  private attach(index: number, yaw: number, pitch: number, roll: number) {
    const joint = JOINTS[index];
    const parent = JOINTS[joint.parent];
    place(this.local, [joint.at[0] - parent.at[0], joint.at[1] - parent.at[1], joint.at[2] - parent.at[2]], yaw, pitch, roll);
    multiply(this.world[index], this.world[joint.parent], this.local);
  }

  private poseTrunk(ask: Performance, clock: number, passes: number, delta: number, phase: number) {
    const angles = REST_ANGLES.map((rest, i) => {
      const hang = rest + 0.05 * Math.sin(clock * 1.1 - i * 0.5) * (i / TRUNK_JOINTS) + 0.03 * ask.walking * Math.sin(phase * 2 - i * 0.6);
      return mix(hang, TRUMPET[i], ask.trumpet);
    });
    let turn = 0;
    if (ask.reach && ask.reaching > 0) {
      const base = JOINTS[TRUNK].at;
      const goal = unapply(this.world[HEAD], unapply(this.root, ask.reach));
      const head = JOINTS[HEAD].at;
      const [gx, gy, gz] = [goal[0] + head[0] - base[0], goal[1] + head[1] - base[1], goal[2]];
      turn = clamp(Math.atan2(-gz, Math.max(gx, 0.25)), -1.1, 1.1);
      const wanted = this.bendTo(Math.hypot(Math.max(gx, 0.1), gz), gy, angles);
      wanted.forEach((angle, i) => {
        angles[i] = mix(angles[i], angle, ask.reaching);
      });
      turn *= ask.reaching;
    }
    const drag = 0.05 * Math.sin(clock * 0.9) + this.headYaw.speed * 0.1;
    let before = 0;
    let yawBefore = 0;
    for (let i = 0; i < TRUNK_JOINTS; i++) {
      const t = i / (TRUNK_JOINTS - 1);
      // The tip is looser than the root, which gives the swing its follow-through.
      const stiffness = mix(90, 38, t);
      const damping = mix(13, 7, t);
      const yaw = turn * ease(0, 0.4, t + 0.2);
      const sway = (drag + 0.05 * ask.walking * Math.sin(phase - i * 0.5)) * (1 - ask.reaching) * t;
      for (let pass = 0; pass < passes; pass++) {
        this.trunkPitch[i].step(angles[i], stiffness, damping, delta);
        this.trunkYaw[i].step(yaw, stiffness, damping, delta);
        this.trunkSway[i].step(sway, stiffness, damping, delta);
      }
      const bend = this.trunkPitch[i].value - REST_ANGLES[i];
      const swing = this.trunkYaw[i].value;
      this.attach(TRUNK + i, swing - yawBefore, bend - before, this.trunkSway[i].value);
      before = bend;
      yawBefore = swing;
    }
  }

  /** Bends the trunk so its tip lands on a point in the plane it hangs in. */
  private bendTo(x: number, y: number, from: number[]) {
    const distance = Math.hypot(x, y);
    const pull = Math.min(1, (REACH * 0.985) / distance);
    const goal = [x * pull, y * pull];
    const joints = [[0, 0]];
    from.forEach((angle, i) => {
      const [px, py] = joints[i];
      joints.push([px + Math.cos(angle) * LENGTHS[i], py + Math.sin(angle) * LENGTHS[i]]);
    });
    const end = joints.length - 1;
    for (let round = 0; round < 6; round++) {
      joints[end] = [...goal];
      for (let i = end - 1; i > 0; i--) joints[i] = toward(joints[i + 1], joints[i], LENGTHS[i]);
      for (let i = 1; i <= end; i++) joints[i] = toward(joints[i - 1], joints[i], LENGTHS[i - 1]);
    }
    return from.map((angle, i) => {
      const raw = Math.atan2(joints[i + 1][1] - joints[i][1], joints[i + 1][0] - joints[i][0]);
      return angle + Math.atan2(Math.sin(raw - angle), Math.cos(raw - angle));
    });
  }

  private poseEars(ask: Performance, passes: number, delta: number, phase: number) {
    const fan = this.flap < 0.95 ? Math.sin((this.flap / 0.95) * Math.PI * 4) * (1 - this.flap / 0.95) * 0.42 : 0;
    this.ears.forEach((ear, index) => {
      const side = index ? -1 : 1;
      const flap = (0.05 + 0.22 * ask.hurry) * ask.walking * Math.sin(phase * 2);
      const target = 0.06 - ask.ears * 0.34 + fan + flap + this.headYaw.speed * 0.12 * side;
      for (let pass = 0; pass < passes; pass++) ear.step(target, 130, 11, delta);
      // Turning the head swings one ear back at the shoulder, which holds it open.
      const open = this.shoulderStop(index, side);
      if (ear.value < open) {
        ear.value = open;
        ear.speed = Math.max(ear.speed, 0);
      }
      this.turnEar(index, side, ear.value, Math.max(clamp(ear.value * 0.7 + ear.speed * 0.09, -0.7, 0.7), open * 0.7));
    });
  }

  private turnEar(index: number, side: number, open: number, tip: number) {
    this.attach(EARS + index * 2, open * side, 0, 0);
    this.attach(EARS + index * 2 + 1, tip * side, 0, 0);
  }

  /** The furthest back an ear can lie before it would sink into the shoulder. */
  private shoulderStop(index: number, side: number) {
    let [low, high] = [-0.6, 1.3];
    for (let round = 0; round < 8; round++) {
      const middle = (low + high) / 2;
      this.turnEar(index, side, middle, middle * 0.7);
      if (this.earClears(index, side)) high = middle;
      else low = middle;
    }
    return high;
  }

  private earClears(index: number, side: number) {
    const [root, tip, chest] = [EARS + index * 2, EARS + index * 2 + 1, CHEST].map((joint) => ({
      frame: this.world[joint], at: JOINTS[joint].at,
    }));
    const [sin, cos] = [Math.sin(EAR.flare), Math.cos(EAR.flare)];
    return EAR_BACK.every(([along, up]) => {
      const inward = -0.1;
      const rest: Vec3 = [
        EAR.hinge[0] - along * cos + inward * sin,
        EAR.hinge[1] + up,
        (EAR.hinge[2] + along * sin + inward * cos) * side,
      ];
      const [a, b] = [root, tip].map(({ frame, at }) => apply(frame, [rest[0] - at[0], rest[1] - at[1], rest[2] - at[2]]));
      const share = ease(0.25, 0.85, along);
      const [x, y, z] = unapply(chest.frame, [mix(a[0], b[0], share), mix(a[1], b[1], share), mix(a[2], b[2], share)]);
      return torso([x + chest.at[0], y + chest.at[1], z + chest.at[2]]) > EAR_GAP;
    });
  }

  private poseLegs(ask: Performance, phase: number) {
    const cycle = phase / (Math.PI * 2);
    const stride = STRIDE * (1 + TROT * ask.hurry) * ask.walking;
    LEGS.forEach((leg, index) => {
      const joint = LEGS_START + index * LEG_JOINTS;
      const parent = leg.front ? CHEST : HIPS;
      const origin = JOINTS[parent].at;
      const hip = apply(this.world[parent], [leg.x - origin[0], LEG.upper - origin[1], leg.z - origin[2]]);
      const at = (((cycle + FOOTFALLS[index]) % 1) + 1) % 1;
      const swing = clamp((at - STANCE) / (1 - STANCE));
      const reach = swing > 0 ? mix(-0.5, 0.5, ease(0, 1, swing)) : 0.5 - at / STANCE;
      const lift = Math.sin(swing * Math.PI) * (0.2 + 0.08 * ask.hurry);
      const foot: Vec3 = [leg.x + reach * stride, lift * ask.walking, leg.z * (1 - 0.1 * ask.walking)];
      // Knees bend forward, more when the foot is up.
      const middle: Vec3 = [
        (hip[0] + foot[0]) / 2 + ask.walking * (0.03 + 0.17 * Math.sin(swing * Math.PI)),
        (hip[1] + foot[1]) / 2,
        (hip[2] + foot[2]) / 2,
      ];
      span(this.world[joint], hip, middle, LEG.upper - LEG.knee);
      span(this.world[joint + 1], middle, foot, LEG.knee);
      place(this.world[joint + 2], foot, 0, -0.5 * Math.sin(swing * Math.PI) * ask.walking * (swing < 0.6 ? 1 : 0.4));
    });
  }
}

function toward(from: number[], to: number[], length: number) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const scale = length / (Math.hypot(dx, dy) || 1);
  return [from[0] + dx * scale, from[1] + dy * scale];
}
