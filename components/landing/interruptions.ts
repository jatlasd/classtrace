import { Bodies, Body, Composite, Constraint, Engine } from "matter-js";
import type { Placement } from "./elephant/stage";

type Bubble = { element: HTMLElement; body: Body; width: number; height: number; put?: string };

/** Lets speech bubbles fall, pile up, be thrown, and be shoved aside by an elephant. */
export class InterruptionPile {
  private readonly engine = Engine.create({ gravity: { x: 0, y: 1, scale: 0.0016 } });
  private readonly bubbles = new Map<HTMLElement, Bubble>();
  private readonly elephant: Body[];
  private walls: Body[] = [];
  private held: { grip: Constraint; bubble: Bubble } | null = null;
  private size = { width: 0, height: 0 };
  private shape = 0;
  private left = 0;
  private pace = 0;
  private floor = 0;

  constructor() {
    this.elephant = [Bodies.rectangle(-4000, 0, 10, 10, { isStatic: true, friction: 0.5 })];
    Composite.add(this.engine.world, this.elephant);
  }

  resize(width: number, height: number) {
    if (width === this.size.width && height === this.size.height) return;
    this.size = { width, height };
    Composite.remove(this.engine.world, this.walls);
    const still = { isStatic: true, friction: 0.7 };
    this.walls = [
      Bodies.rectangle(width / 2, height + 60, width * 6, 120, still),
      Bodies.rectangle(-60, height / 2 - 900, 120, height + 2400, still),
      Bodies.rectangle(width + 60, height / 2 - 900, 120, height + 2400, still),
    ];
    Composite.add(this.engine.world, this.walls);
  }

  /** Holds everything in until the elephant comes, then opens the way out. */
  gate(open: boolean) {
    this.walls[2].collisionFilter.mask = open ? 0 : 0xffffffff;
  }

  /** Drops the first `count` bubbles in, and takes back any that should not be here yet. */
  show(elements: readonly HTMLElement[], count: number, entrance: boolean) {
    elements.forEach((element, index) => {
      const here = this.bubbles.get(element);
      if (index >= count) {
        if (here) this.remove(here);
        return;
      }
      if (here) {
        if (!entrance || (here.body.position.x < this.size.width + 200 && here.body.collisionFilter.mask !== 0)) return;
        this.remove(here);
      }
      if (!entrance) return;
      const [width, height] = [element.offsetWidth, element.offsetHeight];
      const lane = ((index * 0.618 + 0.2) % 1) * 0.8 + 0.06;
      const x = Math.min(this.size.width - width / 2 - 8, Math.max(width / 2 + 8, lane * this.size.width));
      const body = Bodies.rectangle(x, -height - (index % 3) * 60, width, height, {
        chamfer: { radius: Math.min(height / 2.2, 26) },
        restitution: 0.18, friction: 0.5, frictionAir: 0.008, density: 0.001,
        angle: ((index * 37) % 21 - 10) / 60,
      });
      Body.setVelocity(body, { x: ((index * 53) % 7) - 3, y: 9 });
      Composite.add(this.engine.world, body);
      this.bubbles.set(element, { element, body, width, height });
      element.style.visibility = "visible";
    });
  }

  private remove(bubble: Bubble) {
    if (this.held?.bubble === bubble) this.release();
    Composite.remove(this.engine.world, bubble.body);
    this.bubbles.delete(bubble.element);
    bubble.element.style.visibility = "";
    bubble.element.style.transform = "";
  }

  /** Moves the elephant's outline. It is one solid shape, so things can ride on it. */
  push({ x, ground, scale }: Placement, top: number, seconds: number) {
    if (Math.abs(scale - this.shape) > 0.5) {
      this.shape = scale;
      Composite.remove(this.engine.world, this.elephant);
      const part = (cx: number, cy: number, w: number, h: number, radius: number) =>
        Bodies.rectangle(cx * scale, -cy * scale, w * scale, h * scale, {
          isStatic: true, friction: 0.4, chamfer: { radius: radius * scale },
        });
      this.elephant.splice(0, this.elephant.length,
        part(-0.75, 1.35, 2.7, 2.65, 0.6), part(0.95, 1.95, 1.7, 1.9, 0.7), part(1.95, 1.05, 0.5, 1.9, 0.2));
      Composite.add(this.engine.world, this.elephant);
      this.offsets = this.elephant.map((body) => ({ ...body.position }));
      this.left = x;
    }
    const speed = seconds > 0 ? (x - this.left) / (seconds * 60) : 0;
    this.left = x;
    this.pace = speed;
    this.floor = ground - top;
    this.elephant.forEach((body, i) => {
      Body.setPosition(body, { x: x + this.offsets[i].x, y: ground - top + this.offsets[i].y });
      Body.setVelocity(body, { x: Math.max(-40, Math.min(40, speed)), y: 0 });
    });
  }
  private offsets: { x: number; y: number }[] = [];

  grab(element: HTMLElement, x: number, y: number) {
    const bubble = this.bubbles.get(element);
    if (!bubble) return;
    this.release();
    const { body } = bubble;
    const [dx, dy] = [x - body.position.x, y - body.position.y];
    const grip = Constraint.create({
      pointA: { x, y }, bodyB: body, pointB: { x: dx, y: dy }, length: 0, stiffness: 0.12, damping: 0.1,
    });
    Composite.add(this.engine.world, grip);
    this.held = { grip, bubble };
  }
  drag(x: number, y: number) {
    if (this.held) this.held.grip.pointA = { x, y };
  }
  release() {
    if (this.held) Composite.remove(this.engine.world, this.held.grip);
    this.held = null;
  }

  /** Anything the elephant stepped over is flicked out of the way. */
  private clearBehind() {
    const front = this.left + this.shape * 1.1;
    for (const { body } of this.bubbles.values()) {
      if (this.pace > 0.4 && body.position.x < front && body.position.y > this.floor - this.shape * 2.6) this.flick(body);
    }
  }
  private flick(body: Body) {
    if (body.collisionFilter.mask === 0) return;
    body.collisionFilter.mask = 0;
    Body.setVelocity(body, { x: 34 + Math.random() * 14, y: -15 - Math.random() * 9 });
    Body.setAngularVelocity(body, 0.12);
  }
  /** Throws whatever is left off to the right. */
  scatter() {
    for (const { body } of this.bubbles.values()) if (body.position.x < this.size.width) this.flick(body);
  }

  step(seconds: number) {
    this.clearBehind();
    const passes = Math.max(1, Math.ceil(seconds * 61));
    for (let i = 0; i < passes; i++) Engine.update(this.engine, (seconds * 1000) / passes);
    for (const bubble of this.bubbles.values()) {
      const { body: { position: { x, y }, angle }, width, height } = bubble;
      const put = `translate3d(${(x - width / 2).toFixed(1)}px, ${(y - height / 2).toFixed(1)}px, 0) rotate(${angle.toFixed(3)}rad)`;
      // One that has come to rest costs the browser nothing.
      if (put !== bubble.put) bubble.element.style.transform = bubble.put = put;
    }
  }

  clear() {
    for (const bubble of [...this.bubbles.values()]) this.remove(bubble);
    this.release();
  }
}
