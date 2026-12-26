import { dayKey } from './dates';

export const HEAD = 50;
export const GAP = 3;
export const COLS = 3;

/** One line of the photo picker: the name of a day, or some of its photos. */
export interface Row<T> {
  top: number;
  tall: number;
  /** The first photo of the line, counted over the whole album. */
  from: number;
  items: T[];
  /** Only on the line with the day's name, which carries all photos of that day. */
  head?: boolean;
}

/** Where every line of an album goes, so that only the ones on the screen have to be drawn. */
export function rows<T extends { at: number }>(items: T[], cell: number, cols = COLS): Row<T>[] {
  const out: Row<T>[] = [];
  let top = 0;
  const add = (r: Omit<Row<T>, 'top'>) => {
    out.push({ ...r, top });
    top += r.tall;
  };
  for (let i = 0; i < items.length; ) {
    const day = dayKey(items[i].at);
    let end = i + 1;
    while (end < items.length && dayKey(items[end].at) === day) end++;
    add({ tall: HEAD, from: i, items: items.slice(i, end), head: true });
    for (let k = i; k < end; k += cols) add({ tall: cell + GAP, from: k, items: items.slice(k, Math.min(k + cols, end)) });
    i = end;
  }
  return out;
}

export const heightOf = (all: Row<unknown>[]) => (all.length ? all[all.length - 1].top + all[all.length - 1].tall : 0);

/** The line that holds this height. */
export function rowAt(all: Row<unknown>[], y: number) {
  let lo = 0;
  let hi = all.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (all[mid].top <= y) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, lo);
}
