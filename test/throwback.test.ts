import { expect, test } from 'vitest';
import type { OldPhoto } from '../src/lib/native';
import { gather, round, spread } from '../src/lib/throwback';
import type { Entry } from '../src/lib/types';

const on = (y: number, m: number, d: number, h = 12, s = 0) => new Date(y, m - 1, d, h, 0, s).getTime();
const now = on(2026, 12, 27, 15);
const pic = (id: string, at: number): OldPhoto => ({ id, uri: id, kind: 'image', at });

test('a day belongs to the nearest time round, also over New Year and on 29 February', () => {
  expect(round(on(2024, 12, 27, 0), now)).toEqual({ ago: 2, off: 0 });
  expect(round(on(2025, 12, 31, 23), on(2027, 1, 1))).toEqual({ ago: 1, off: -1 });
  expect(round(on(2024, 1, 2), on(2026, 12, 31))).toEqual({ ago: 3, off: 2 });
  expect(round(on(2024, 2, 29), on(2027, 2, 28))).toEqual({ ago: 3, off: 1 });
  expect(round(on(2023, 2, 28), on(2028, 2, 29))).toEqual({ ago: 5, off: 0 });
});

test('photos of the day itself go before those of the days around it, and this year stays out', () => {
  const day = [pic('a', on(2024, 12, 27)), pic('b', on(2024, 12, 27, 9)), pic('c', on(2020, 12, 27))];
  const around = [pic('d', on(2023, 12, 25)), pic('e', on(2026, 12, 27, 8)), pic('f', on(2023, 11, 2))];
  const r = gather([...day, ...around], [], [], [], now);
  expect(r.near).toBe(false);
  expect(r.years.map((y) => [y.ago, y.items.map((o) => o.id)])).toEqual([[2, ['b', 'a']], [6, ['c']]]);
  const quiet = gather(around, [], [], [], now);
  expect([quiet.near, quiet.years.map((y) => y.items[0].id)]).toEqual([true, ['d']]);
  expect(gather([], [], [], [], now)).toEqual({ years: [], near: false });
});

test('a photo found in two places comes up once, and knows the entry that has it', () => {
  const at = on(2024, 12, 27, 10);
  const e = { id: 'e1', at, media: [{ id: 'm1', kind: 'image', file: 'm1.jpg', at }, { id: 'm2', kind: 'image', file: 'm2.jpg', at: at + 60_000 }, { id: 'v', kind: 'audio', file: 'v.m4a', at }], links: [] } as unknown as Entry;
  const burst = [pic('p1', at + 300), pic('p2', at + 800)];
  const [y] = gather(burst, [pic('g1', at + 120), pic('g2', at + 5000)], [e], [], now).years;
  expect(y.items.map((o) => [o.id, o.from, o.entryId])).toEqual([['p1', 'phone', 'e1'], ['p2', 'phone', 'e1'], ['g2', 'google', undefined], ['j-m2', 'journal', 'e1']]);
});

test('hidden photos stay away', () => {
  expect(gather([pic('a', on(2024, 12, 27)), pic('b', on(2023, 12, 27))], [], [], ['a'], now).years.map((y) => y.ago)).toEqual([3]);
});

test('a year with many photos is thinned from end to end', () => {
  const all = Array.from({ length: 90 }, (_, i) => i);
  const few = spread(all);
  expect([few.length, few[0], few.at(-1), new Set(few).size]).toEqual([20, 0, 89, 20]);
  expect(spread([1, 2])).toEqual([1, 2]);
});
