"use client";

import { useEffect, useRef, type RefObject } from "react";
import { HIDE_NOTES } from "../landing-observations";
import { ACTS, blend, type Act } from "./acts";
import { BRISK, CYCLE, ElephantBody, FLAT_OUT, standing, TROT } from "./body";
import { LABEL_BOX, writeLabel, writeSheet } from "./hide";
import { clamp, ease, mix } from "./matrix";
import { cameraMatrix, ElephantRenderer, project, type Camera } from "./renderer";
import { CHEST, HEAD, type Vec3 } from "./rig";
import { gesture, runStageFrame, stage, type Offer } from "./stage";

/** Written by scripts/bake-elephant.mjs, already gzipped. */
const MESH = new URL("./elephant.bin", import.meta.url);
const LIFT = 0.24;
const CONTROLS = "a, button, input, textarea, select, summary, label, [data-solid]";

const damp = (from: number, to: number, rate: number, delta: number) =>
  to + (from - to) * Math.exp(-rate * delta);
const linear = (hex: string): Vec3 => {
  const channel = (from: number) => (parseInt(hex.slice(from, from + 2), 16) / 255) ** 2.2;
  return [channel(1), channel(3), channel(5)];
};
const PETROL = linear("#073f40");
const MARIGOLD = linear("#ff931e");

type Ground = { top: number; bottom: number; colour: Vec3; dark: boolean };

/** The elephant, drawn once behind the whole page, and the loop that moves it. */
export function ElephantStage({ root, napping }: { root: RefObject<HTMLElement | null>; napping: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nappingRef = useRef(napping);
  useEffect(() => {
    nappingRef.current = napping;
    stage.wake();
  }, [napping]);

  useEffect(() => {
    const page = root.current;
    const canvas = canvasRef.current;
    if (!page || !canvas || typeof window.matchMedia !== "function") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let renderer: ElephantRenderer | null = null;
    let live = true;
    let handle = 0;
    const body = new ElephantBody();
    const ask = standing();
    const labelCanvas = document.createElement("canvas");
    let font = "sans-serif";

    let acts: (Act & { top: number; box: HTMLElement })[] = [];
    let grounds: Ground[] = [];
    let stale = true;
    let awakeUntil = 0;
    let last = performance.now();
    let time = 0;
    let scroll = window.scrollY;
    let before: { x: number; ground: number; scale: number; heading: number; distance: number } | null = null;
    let pace = 0;
    const marks = new Float32Array(256);
    let label = { text: undefined as string | null | undefined, show: 0, written: 0, marked: 0 };
    let ground = MARIGOLD;
    let night = 0;
    const pointer = { x: 0, y: 0, until: 0, keen: 0, down: false, from: 0 };
    const spin = { value: 0, speed: 0 };
    let quality = 1;
    let frames: number[] = [];
    let drawn = true;

    function measure() {
      const height = window.innerHeight;
      const top = window.scrollY;
      const narrow = window.innerWidth < 900;
      const scenes = new Map(
        [...page!.querySelectorAll<HTMLElement>("[data-scene]")].map((element) => {
          const box = element.getBoundingClientRect();
          return [element.dataset.scene!, { element, top: box.top + top, height: box.height }] as const;
        }),
      );
      acts = ACTS.flatMap((act) => {
        const scene = scenes.get(act.scene);
        const box = page!.querySelector<HTMLElement>(`[data-stand="${act.stand}"]`);
        // A stand can be for one size of screen only, and so can an act.
        if (!scene || !box?.offsetWidth || act.wide === narrow) return [];
        const at = act.enter === undefined
          ? scene.top + (act.at ?? 0) * Math.max(0, scene.height - height)
          : scene.top - height * (1 - act.enter);
        return [{ ...act, pose: { ...act.pose, ...(narrow ? act.narrow : null) }, top: at, box }];
      });
      grounds = [...scenes.values()].map(({ element, top: start, height: tall }) => ({
        top: start,
        bottom: start + tall,
        colour: linear(element.dataset.ground!),
        dark: element.dataset.ground === "#073f40",
      }));
      stale = false;
    }

    function frame(now: number) {
      handle = requestAnimationFrame(frame);
      if (!renderer) return;
      const napping = nappingRef.current;
      const still = napping;
      const gap = now - last;
      const moved = Math.abs(window.scrollY - scroll) > 0.3;
      if (still && !stale && !moved && now > awakeUntil) return;
      last = now;
      const delta = clamp(gap / 1000, 0, 0.1);
      if (stale) measure();
      if (moved) awakeUntil = now + 200;
      if (!still) time += delta;

      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      const tall = canvas!.clientHeight;
      const jump = Math.abs(window.scrollY - scroll) > height * 1.3;
      scroll = still || jump ? window.scrollY : damp(scroll, window.scrollY, 16, delta);

      /* Where in the script are we? */
      let index = 0;
      while (index + 1 < acts.length && acts[index + 1].top <= scroll) index++;
      const from = acts[index];
      const to = acts[index + 1];
      if (!from) return;
      let t = to && !to.cut ? ease(from.top, to.top, scroll) : 0;
      if (from.stand === to?.stand) t = clamp((scroll - from.top) / Math.max(1, to.top - from.top));
      const pose = to && !to.cut ? blend(from.pose, to.pose, t) : from.pose;
      const place = (act: typeof from) => {
        const box = act.box.getBoundingClientRect();
        const scale = Math.min(box.width / act.pose.fit[0], box.height / act.pose.fit[1]);
        return {
          x: box.left + box.width / 2 + (act.slide ?? 0) * (width / 2 + scale * 3),
          y: act.pose.grounded ? box.bottom - (act.pose.centre[1] + LIFT) * scale : box.top + box.height / 2,
          scale,
        };
      };
      const [a, b] = [place(from), to && !to.cut ? place(to) : null];
      const spot = b
        ? { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), scale: a.scale * (b.scale / a.scale) ** t }
        : a;

      /* Turn by hand, then swing back. */
      if (!pointer.down) {
        spin.speed += (-spin.value * 26 - spin.speed * 5.4) * delta;
        spin.value += spin.speed * delta;
      }
      const heading = pose.heading + (still ? 0 : spin.value);

      /* Feet only move as far as it travels. */
      const here = {
        x: spot.x, ground: spot.y + pose.centre[1] * spot.scale, scale: spot.scale, heading, distance: stage.distance,
      };
      if (before && !jump && !(from.cut && Math.abs(before.x - here.x) > width * 0.5)) {
        const ahead = Math.cos(heading) || 0;
        const moving = (here.x - before.x) / spot.scale + (here.distance - before.distance);
        const away = Math.log(before.scale / here.scale) * 2.4 * Math.abs(Math.sin(heading));
        const step = moving * (Math.abs(ahead) > 0.25 ? Math.sign(ahead) : 0) + Math.abs(heading - before.heading) * 0.55 + (Math.sin(heading) > 0.5 ? away : 0);
        ask.steps += clamp(step / (CYCLE * (1 + TROT * ask.hurry)), -FLAT_OUT * delta, FLAT_OUT * delta);
        pace = damp(pace, delta ? Math.abs(step) / delta : 0, 7, delta);
      }
      before = here;
      ask.walking = still ? 0 : ease(0.06, 0.5, pace);
      ask.hurry = still ? 0 : ease(BRISK * CYCLE, BRISK * CYCLE * 2, pace);
      ask.heading = heading;

      /* The picture is flat on to the reader, so screen and world line up. */
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      const [cx, cy, cz] = pose.centre;
      const at: Vec3 = [cos * cx + sin * cz, cy, -sin * cx + cos * cz];
      const camera: Camera = {
        at,
        yaw: 0,
        pitch: mix(0.02, 0.085, pose.grounded),
        span: tall / spot.scale,
        shift: [spot.x / width - 0.5, spot.y / tall - 0.5],
      };
      const world = (x: number, y: number, depth: number): Vec3 => [
        at[0] + (x - spot.x) / spot.scale, at[1] - (y - spot.y) / spot.scale, at[2] + depth,
      ];

      /* Look at the pointer, or at whatever the scene is holding out. A cheer needs the trunk. */
      const act = stage.gesture;
      const since = act ? (now - act.at) / 1000 : 9;
      const cheering = act?.kind === "cheer" && since < 1.1;
      let offer: ReturnType<Offer> = null;
      for (const held of stage.offers) offer ??= held();
      const interested = offer ?? (now < pointer.until && !still && !cheering ? pointer : null);
      pointer.keen = damp(pointer.keen, interested ? 1 : 0, interested ? 6 : 2.2, delta);
      if (interested) {
        const trunkSide = offer?.depth ?? clamp((interested.x - spot.x) / spot.scale * Math.tan(-heading), 0.7, 2.4);
        const target = world(interested.x, interested.y, trunkSide);
        ask.look = target;
        const shoulder = body.find(HEAD, [2, 2.1, 0]);
        const stretch = Math.hypot(target[0] - shoulder[0], target[1] - shoulder[1]);
        ask.reach = target;
        ask.reaching = damp(ask.reaching, offer?.look ? 0 : pose.reaching * (offer ? 1 : ease(3.4, 2.1, stretch)), 5, delta);
      } else {
        ask.look = null;
        ask.reaching = damp(ask.reaching, 0, cheering ? 14 : 3, delta);
      }

      /* Yes, no, hooray, and an ear flap on hearing a question. */
      const fade = ease(0, 0.12, since) * (1 - ease(0.9, 1.35, since));
      const live = still ? 0 : fade;
      ask.headPitch = pose.headPitch + (act?.kind === "nod" ? -Math.sin(since * 10.5) * 0.42 * live : 0);
      ask.headYaw = pose.headYaw + (act?.kind === "shake" ? Math.sin(since * 11.5) * 0.85 * live : 0);
      ask.trumpet = mix(pose.trumpet, 1, act?.kind === "cheer" ? live : 0);
      ask.ears = pose.ears - (act?.kind === "cheer" ? 1.4 * live : act?.kind === "flick" ? 1.1 * live * Math.abs(Math.sin(since * 6)) : 0);
      ask.sleepy = napping ? 1 : 0;
      if (live) awakeUntil = now + 200;

      body.step(ask, time, delta, still);

      /* Shade it with the colour it is standing on. */
      const floor = scroll + spot.y + (cy * spot.scale) * pose.grounded;
      const under = grounds.find(({ top, bottom }) => floor >= top && floor < bottom) ?? grounds.at(floor < 0 ? 0 : -1);
      if (under) {
        const rate = still ? 1e3 : 7;
        ground = ground.map((v, i) => damp(v, under.colour[i], rate, delta)) as Vec3;
        night = damp(night, under.dark ? 1 : 0, rate, delta);
      }

      /* Highlighter fades in and out note by note. */
      let changed = false;
      const wanted = new Set(stage.lit.notes.map((note) => note + 1));
      marks.forEach((value, i) => {
        const next = damp(value, wanted.has(i) ? 255 : 0, still ? 1e3 : 7, delta);
        if (Math.abs(next - value) > 0.4) changed = true;
        marks[i] = next;
      });
      if (changed) renderer.setMarks(Uint8Array.from(marks));

      if (label.text !== stage.label.text) {
        label = { ...label, text: stage.label.text, written: 0, marked: 0 };
        renderer.setLabel(writeLabel(labelCanvas, stage.label.text, font));
      }
      const writing = label.text === null ? 1 : clamp((now - stage.label.at) / 1300);
      label.written = still ? 1 : writing;
      label.marked = damp(label.marked, label.text !== null && stage.lit.label ? 1 : 0, still ? 1e3 : 5, delta);
      label.show = damp(label.show, label.text !== null || pose.patch > 0.5 ? 1 : 0, still ? 1e3 : 6, delta);

      // Scenes hang things on the elephant, so they need to know where it is in this frame.
      const view = cameraMatrix(camera, width / tall);
      stage.locate = (part) => {
        const point = part === "trunk"
          ? body.trunkTip()
          : body.find(CHEST, [LABEL_BOX[0] + LABEL_BOX[2] / 2, LABEL_BOX[1] + LABEL_BOX[3] / 2, 0.85]);
        const seen = project(view, point);
        return { x: seen.x * width, y: seen.y * tall };
      };
      runStageFrame({
        delta, width, height, still,
        elephant: here,
      });

      // Nothing to draw while it is out of sight, once it has been wiped away.
      const visible = Math.abs(spot.x - width / 2) < width / 2 + spot.scale * 3.4 && here.ground > -spot.scale && here.ground - spot.scale * 3.6 < height;
      if (!visible && !drawn) return;
      drawn = visible;
      const ratio = Math.min(window.devicePixelRatio || 1, 2) * quality;
      const [w, h] = [Math.round(width * ratio), Math.round(tall * ratio)];
      if (canvas!.width !== w || canvas!.height !== h) [canvas!.width, canvas!.height] = [w, h];
      renderer.draw(body, camera, {
        ground,
        shade: [0.018 * (1 - night), 0.06 * (1 - night), 0.062 * (1 - night), 0.78],
        ribbon: PETROL.map((v, i) => mix(v, MARIGOLD[i], night)) as Vec3,
        mark: MARIGOLD,
        hush: pose.hush,
        label: [label.show, label.written, label.marked],
      }, w, h);
      if (!page!.dataset.elephant) page!.dataset.elephant = "live";

      if (!still && !document.hidden && gap < 1000) settleQuality(gap);
    }

    /** Gives up sharpness before smoothness, and the drawing before the page. */
    function settleQuality(gap: number) {
      frames.push(gap);
      const spent = frames.reduce((sum, each) => sum + each, 0);
      if (frames.length < 3 || (frames.length < 45 && spent < 1500)) return;
      const middle = [...frames].sort((a, b) => a - b)[frames.length >> 1];
      frames = [];
      if (middle > 160 || (middle > 90 && quality <= 0.5)) close();
      else if (middle > 38 && quality > 0.5) quality = Math.max(0.5, quality * 0.75);
    }

    /** Without the drawing, the page lays itself out flat and uses pictures. */
    function close() {
      const reading = page!.dataset.elephant
        ? [...page!.querySelectorAll<HTMLElement>("[data-scene]")].find((scene) => scene.getBoundingClientRect().bottom > window.innerHeight / 2)
        : null;
      cancelAnimationFrame(handle);
      renderer?.dispose();
      renderer = null;
      stage.locate = null;
      delete page!.dataset.elephant;
      page!.dataset.flat = "";
      // The flat layout is much shorter, so keep the reader's place in it.
      if (reading && window.scrollY > 0) reading.scrollIntoView({ behavior: "instant", block: "start" });
    }

    /* Pointer: look, reach, poke, and spin. */
    const near = (x: number, y: number) => {
      if (!before) return false;
      const up = (before.ground - y) / before.scale;
      const across = Math.abs(x - before.x) / before.scale;
      const tip = stage.locate?.("trunk");
      return (across < 1.9 && up > 0 && up < 3.1) || Boolean(tip && Math.hypot(tip.x - x, tip.y - y) < before.scale * 0.5);
    };
    const onMove = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.until = performance.now() + (event.pointerType === "mouse" ? 5000 : 1600);
      if (pointer.down && before) {
        const turn = (event.clientX - pointer.from) / before.scale;
        pointer.from = event.clientX;
        spin.value += turn * 0.9;
        spin.speed = turn * 14;
        if (Math.abs(spin.value) > 0.05) page.dataset.turning = "";
      }
    };
    const onDown = (event: PointerEvent) => {
      onMove(event);
      if ((event.target as HTMLElement).closest(CONTROLS) || !near(event.clientX, event.clientY)) return;
      pointer.down = true;
      pointer.from = event.clientX;
    };
    const onUp = () => {
      if (pointer.down && page.dataset.turning === undefined && !nappingRef.current) gesture("cheer");
      pointer.down = false;
      delete page.dataset.turning;
    };
    const onCancel = () => {
      pointer.down = false;
      delete page.dataset.turning;
    };
    const onLeave = () => {
      pointer.until = 0;
    };

    const refresh = () => {
      stale = true;
      awakeUntil = performance.now() + 400;
    };
    stage.wake = refresh;
    const resized = new ResizeObserver(refresh);
    resized.observe(page);
    window.addEventListener("resize", refresh);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    document.documentElement.addEventListener("pointerleave", onLeave);
    const onReduced = () => {
      if (reduced.matches) close();
    };
    reduced.addEventListener("change", onReduced);
    const onLost = (event: Event) => {
      event.preventDefault();
      close();
    };
    canvas.addEventListener("webglcontextlost", onLost);

    async function open() {
      if (reduced.matches) return close();
      const response = await fetch(MESH);
      if (!response.ok || !response.body) return close();
      const mesh = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      font = getComputedStyle(page!).fontFamily;
      // The fallback faces may not exist here, so only wait for the first one.
      await document.fonts?.load(`600 40px ${font.split(",")[0]}`).catch(() => {});
      if (!live) return;
      renderer = ElephantRenderer.open(canvas!, mesh);
      if (!renderer) return close();
      renderer.setSheet(writeSheet(HIDE_NOTES, font));
      last = performance.now();
      refresh();
      handle = requestAnimationFrame(frame);
    }
    void open().catch(() => {
      if (live) close();
    });

    return () => {
      live = false;
      cancelAnimationFrame(handle);
      resized.disconnect();
      window.removeEventListener("resize", refresh);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      reduced.removeEventListener("change", onReduced);
      canvas.removeEventListener("webglcontextlost", onLost);
      stage.wake = () => {};
      close();
      delete page.dataset.flat;
    };
  }, [root]);

  return <canvas ref={canvasRef} aria-hidden="true" className="elephant-canvas" />;
}
