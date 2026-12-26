import { useSyncExternalStore } from 'react';

/** The room there is: 0 is a phone, 1 a tablet held upright or half its screen, 2 a tablet on its side. */
export type Wide = 0 | 1 | 2;

/** The keyboard makes the window lower but never the screen, so the height is taken from the screen: a tablet stays a tablet while typing, and a phone on its side stays a phone. */
export const wideOf = (window: number, screenW: number, screenH: number): Wide => (Math.min(screenW, screenH) < 600 || window < 660 ? 0 : window < 960 ? 1 : 2);

const read = () => wideOf(innerWidth, screen.width, screen.height);
let now: Wide = 0;
const heard = new Set<() => void>();
const look = () => {
  const next = read();
  document.documentElement.dataset.wide = String(next);
  if (next === now) return;
  now = next;
  heard.forEach((f) => f());
};
/** Called once, before anything is drawn. */
export function watchWide() {
  look();
  addEventListener('resize', look);
}

export const useWide = () => useSyncExternalStore((f) => { heard.add(f); return () => void heard.delete(f); }, () => now);
