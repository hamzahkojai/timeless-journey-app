/** The elastic around a book is made of short pieces while it moves. Each only slides and slants, so it stays smooth while pages are being drawn. */
export const PIECES = 16;

/** How far the elastic is from its place at height `v` (0 to 1), as a share of the book's width, at each step of being pulled off. */
const STEPS: { at: number; x: (v: number) => number; wide: number; seen: number; ease: string }[] = [
  { at: 0, x: () => 0, wide: 1, seen: 1, ease: 'cubic-bezier(.3, 0, .3, 1)' },
  // A finger pulls the middle out, over the edge.
  { at: 0.42, x: (v) => 0.2 * Math.sin(Math.PI * v) ** 0.8, wide: 0.86, seen: 1, ease: 'cubic-bezier(.5, 0, .8, .6)' },
  // The ends follow with a snap,
  { at: 0.62, x: (v) => 0.1 + 0.06 * Math.sin(Math.PI * v), wide: 0.9, seen: 1, ease: 'cubic-bezier(.2, .6, .4, 1)' },
  // and it goes around to the back.
  { at: 0.78, x: (v) => 0.088 - 0.012 * Math.sin(Math.PI * v), wide: 0.8, seen: 1, ease: 'ease-in' },
  { at: 1, x: () => 0.055, wide: 0.2, seen: 0, ease: 'linear' },
];

/** What piece `i` does, on a book of `w` by `h`. The end of each piece meets the start of the next. */
export function pull(i: number, w: number, h: number): Keyframe[] {
  const a = i / PIECES, b = (i + 1) / PIECES, tall = h / PIECES;
  return STEPS.map(({ at, x, wide, seen, ease }) => {
    const p = x(a) * w, q = x(b) * w;
    return { offset: at, easing: ease, opacity: seen, transform: `translateX(${((p + q) / 2).toFixed(2)}px) skewX(${Math.atan((q - p) / tall).toFixed(4)}rad) scaleX(${wide})` };
  });
}

const run = async (strap: Element | null | undefined, ms: number, back: boolean) => {
  const book = strap?.parentElement;
  if (!strap || !book || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const w = book.offsetWidth, h = book.offsetHeight;
  await Promise.all([...strap.children].map((el, i) => el.animate(pull(i, w, h), { duration: ms, fill: 'both', direction: back ? 'reverse' : 'normal' }).finished.catch(() => {})));
};
export const unstrap = (strap?: Element | null, ms = 520) => run(strap, ms, false);
export const strapOn = (strap?: Element | null, ms = 420) => run(strap, ms, true);
