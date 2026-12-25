const PER_SCREEN = 1100;
const LONGEST = 4400;
const STOPS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

let stop = () => {};

/** Scrolls there at walking pace, unless the visitor does anything else. */
export function glide(top: number) {
  stop();
  const from = window.scrollY;
  const length = Math.min(LONGEST, 450 + (Math.abs(top - from) / window.innerHeight) * PER_SCREEN);
  let began: number | null = null;
  let handle = requestAnimationFrame(function step(now) {
    began ??= now;
    const t = Math.min(1, (now - began) / length);
    window.scrollTo({ top: from + (top - from) * (t * t * (3 - 2 * t)), behavior: "instant" });
    if (t < 1) handle = requestAnimationFrame(step);
    else stop();
  });
  stop = () => {
    cancelAnimationFrame(handle);
    for (const name of STOPS) window.removeEventListener(name, stop);
    stop = () => {};
  };
  for (const name of STOPS) window.addEventListener(name, stop, { passive: true });
}
