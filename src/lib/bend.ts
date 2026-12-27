/** The movement of a ring binder. Leaf 0 is glued to the front cover, and leaf `n` is the right page of entry n - 1 with the left page of entry n on its back. */

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** How far the eye is from the book, and how much the book leans back at rest. */
export const CAMERA = 4.6, TILT = 0.1;
const soft = (x: number) => x * x * (3 - 2 * x);

/** How far leaf `j` is over, from 0 (right) to 1 (left), with the book open at `now`. `fan` is how many leaves are in the air at once. */
export const turned = (j: number, now: number, fan = 1) => (j <= 0 ? clamp(now + 1) : clamp((now - j + 0.5) / fan + 0.5));

/** The angle of the paper at `s`, from 0 at the rings to 1 at the edge. A positive `curl` lets the edge go first. */
export function angle(s: number, t: number, curl: number) {
  const x = clamp(t + curl * (s - 0.5) * Math.sin(Math.PI * t));
  return Math.PI * (0.5 * x + 0.5 * soft(x));
}

/** Where a bent leaf lies: its leftmost and rightmost point, and its height. */
export function reach(t: number, curl: number) {
  let x = 0, z = 0, lo = 0, hi = 0, top = 0;
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = angle((i + 0.5) / n, t, curl);
    x += Math.cos(a) / n;
    z += Math.sin(a) / n;
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
    top = Math.max(top, z);
  }
  return { lo, hi, top };
}

/** The height of a page for a width of 1: the shape of the room there is, within reason. */
export const shape = (w: number, h: number) => clamp(h / (w / 2.27) - 0.2, 1.22, 1.85);
/** How wide a page is, with the book open and with it closed. */
export function pageWidth(w: number, h: number, tall: number) {
  const open = Math.min(w / 2.27, h / (tall + 0.2));
  return { open, closed: Math.min(w / 1.35, h / (tall + 0.24), open * 1.3) };
}
/** Where the front cover of the closed book lies on a canvas. */
export function closedBox(w: number, h: number) {
  const tall = shape(w, h), px = pageWidth(w, h, tall).closed, high = (tall + 0.072) * px;
  return { x: w / 2 - px * 0.5, y: (h - high) / 2, w: px * 1.056, h: high };
}

/** Where a point of the left page lies on a canvas, with the book open and at rest. The page is 1000 wide and `tall` thousand high. `k` is the size of one point there. */
export function onLeft(w: number, h: number, tall: number, x: number, y: number) {
  const px = pageWidth(w, h, tall).open, up = tall / 2 - y / 1000, far = CAMERA / (CAMERA + up * Math.sin(TILT));
  return { x: w / 2 + ((px * (x - 1000)) / 1000) * far, y: h / 2 - px * up * Math.cos(TILT) * far, k: (px / 1000) * far };
}

/** The page to stop at when the finger lets go. A quick flick always turns one, and a hard one a few. */
export function landing(from: number, now: number, speed: number, last: number) {
  let to = Math.round(now + clamp(speed * 0.16, -3, 3));
  if (to === from && Math.abs(speed) > 0.9 && (now - from) * speed >= 0) to = from + Math.sign(speed);
  return clamp(to, -1, last);
}
