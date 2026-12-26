/** How far a page of an entry is turned: -1 is the entry before, 0 is flat, 1 is the entry after. */

/** The angle that keeps the free edge of the page under the finger. */
const lift = (part: number) => (Math.acos(1 - Math.min(1, Math.max(0, part))) * 180) / Math.PI;

export type Pose = { shown: boolean; angle: number; dark: number };

/** Where a page lies. `place` is -1 for the page before, 0 for the open one and 1 for the page after. */
export function pose(place: number, turn: number): Pose {
  const far = Math.min(1, Math.abs(turn));
  const flat = { shown: true, angle: 0, dark: 0 };
  // The page after lies underneath and comes out of the shadow.
  if (place > 0) return { ...flat, shown: turn > 0, dark: 0.55 * (1 - far) };
  // The page before is folded away on the left and comes back over this one.
  if (place < 0) return { ...flat, shown: turn < 0, angle: -lift(1 - far), dark: 0.4 * (1 - far) };
  return turn > 0 ? { ...flat, shown: far < 1, angle: -lift(far), dark: 0.4 * far } : { ...flat, dark: 0.55 * far };
}

/** The first or last page has nothing to turn to, so it only gives a little. */
export const give = (dx: number, width: number) => (Math.sign(dx) * width * 0.16 * Math.abs(dx)) / (Math.abs(dx) + width * 0.5);

/** Which way to go when the finger lets go: far enough, or a quick flick. `speed` is in pages a second, the same way round as `turn`. */
export function letGo(turn: number, speed: number): -1 | 0 | 1 {
  const way = Math.sign(turn) as -1 | 0 | 1;
  if (!way) return 0;
  const along = speed * way;
  if (along < -0.6) return 0;
  return along > 0.9 || Math.abs(turn) > 0.3 ? way : 0;
}
