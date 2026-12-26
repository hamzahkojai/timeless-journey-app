import { expect, test } from 'vitest';
import { rows } from '../src/lib/rows';
import { wideOf } from '../src/lib/wide';

test('phones keep their layout, upright and on their side', () => {
  expect(wideOf(360, 360, 800)).toBe(0);
  expect(wideOf(915, 915, 412)).toBe(0);
});
test('a tablet gets one layout upright and one on its side', () => {
  expect(wideOf(800, 800, 1280)).toBe(1);
  expect(wideOf(1280, 1280, 800)).toBe(2);
  expect(wideOf(1205, 1205, 753)).toBe(2);
});
test('half of a split tablet screen that is as narrow as a phone looks like one', () => {
  expect(wideOf(420, 1280, 800)).toBe(0);
  expect(wideOf(700, 1280, 800)).toBe(1);
});
test('the photo picker can have more photos on a line', () => {
  const day = Array.from({ length: 13 }, (_, i) => ({ at: 1e12 + i }));
  expect(rows(day, 100, 6).map((r) => r.items.length)).toEqual([13, 6, 6, 1]);
  expect(rows(day, 100).map((r) => r.items.length)).toEqual([13, 3, 3, 3, 3, 1]);
});
