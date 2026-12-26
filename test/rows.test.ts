import { expect, test } from 'vitest';
import { GAP, HEAD, heightOf, rowAt, rows } from '../src/lib/rows';

const day = (d: number, n: number) => Array.from({ length: n }, (_, i) => ({ at: new Date(2020, 0, d, 12, 0, 59 - i).getTime() }));

test('each day has its name and then its photos, three to a line', () => {
  const all = rows([...day(3, 4), ...day(1, 2)], 100);
  expect(all.map((r) => [r.head ? 'day' : 'photos', r.from, r.items.length, r.top])).toEqual([
    ['day', 0, 4, 0], ['photos', 0, 3, HEAD], ['photos', 3, 1, HEAD + 100 + GAP],
    ['day', 4, 2, HEAD + 2 * (100 + GAP)], ['photos', 4, 2, 2 * HEAD + 2 * (100 + GAP)],
  ]);
  expect(heightOf(all)).toBe(2 * HEAD + 3 * (100 + GAP));
});

test('finds the line at any height, also outside the list', () => {
  const all = rows(Array.from({ length: 300 }, (_, i) => day(300 - i, 1 + (i % 7))).flat(), 118.6);
  for (const [i, r] of all.entries()) expect([rowAt(all, r.top), rowAt(all, r.top + r.tall - 0.01)]).toEqual([i, i]);
  expect(rowAt(all, -500)).toBe(0);
  expect(rowAt(all, 1e9)).toBe(all.length - 1);
  expect(rowAt([], 50)).toBe(0);
  expect(heightOf([])).toBe(0);
});
