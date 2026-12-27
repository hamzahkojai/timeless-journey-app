/** The path of a picture between a folder and its place on the folder's page. Plain numbers, so it can be tested. */
export interface Pt { x: number; y: number }
/** Where the middle of a picture is, its size next to its full size, and how it is turned in degrees. */
export interface Pose extends Pt { s: number; r: number }

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Picks up speed and lands softly, without a long crawl at the end. */
export const leap = (t: number) => 1 - (1 - t ** 1.45) ** 2.3;
/** Gathers speed, and slows down just before the folder. */
export const gather = (t: number) => (t < 0.55 ? (t / 0.55) ** 2 * 0.55 : 1 - ((1 - t) / 0.45) ** 2 * 0.45);

/** Out of the folder: straight up first, then over in a curve. `rise` is how far it is pulled up before it turns. */
export function poseAt(from: Pose, to: Pt, rise: number, e: number): Pose & { tilt: number } {
  const c1 = { x: mix(from.x, to.x, 0.3), y: from.y - rise }, c2 = { x: to.x, y: Math.min(to.y, from.y) - rise * 0.22 };
  const u = 1 - e, k = [u ** 3, 3 * u * u * e, 3 * u * e * e, e ** 3];
  const side = Math.sign(to.x - from.x) || 1, swing = Math.sin(Math.PI * e);
  return {
    x: k[0] * from.x + k[1] * c1.x + k[2] * c2.x + k[3] * to.x,
    y: k[0] * from.y + k[1] * c1.y + k[2] * c2.y + k[3] * to.y,
    s: mix(from.s, 1, e) + 0.05 * swing,
    r: mix(from.r, 0, e) + side * 5 * swing,
    tilt: side * 24 * swing,
  };
}

/**
 * The whole way in small steps, and the moment (0 to 1) at which the picture is clear of the folder's front,
 * so it can pass from behind it to before it. With `back` the picture goes home instead.
 */
export function arc(from: Pose, to: Pt, size: { w: number; h: number }, front: number, rise: number, back = false, steps = 40) {
  const poses = Array.from({ length: steps + 1 }, (_, i) => poseAt(from, to, rise, back ? 1 - gather(i / steps) : leap(i / steps)));
  const clear = (p: Pose) => p.y + (p.s * size.h) / 2 < front;
  const i = back ? poses.findLastIndex(clear) : poses.findIndex(clear);
  return { poses, pass: i < 0 ? (back ? 0.72 : 0.3) : i / steps };
}

/** The matrix that lays a flat w by h box exactly over four corners, given clockwise from the top left. */
export function quad(w: number, h: number, [p0, p1, p2, p3]: Pt[]): number[] {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, sx = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, sy = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
  return [
    (p1.x - p0.x + g * p1.x) / w, (p1.y - p0.y + g * p1.y) / w, 0, g / w,
    (p3.x - p0.x + k * p3.x) / h, (p3.y - p0.y + k * p3.y) / h, 0, k / h,
    0, 0, 1, 0,
    p0.x, p0.y, 0, 1,
  ];
}
