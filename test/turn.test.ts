import { expect, test } from 'vitest';
import { give, letGo, pose } from '../src/lib/turn';

test('at rest only the open page shows, lying flat', () => {
  expect([-1, 0, 1].map((p) => pose(p, 0).shown)).toEqual([false, true, false]);
  expect(pose(0, 0)).toMatchObject({ angle: 0, dark: 0 });
});

test('going on folds the open page away and uncovers the next', () => {
  expect(pose(1, 0.5).shown).toBe(true);
  expect(pose(-1, 0.5).shown).toBe(false);
  // The free edge stays under the finger.
  expect(Math.cos((pose(0, 0.25).angle * Math.PI) / 180)).toBeCloseTo(0.75);
  expect(pose(0, 1).shown).toBe(false);
  expect(pose(1, 1)).toEqual({ shown: true, angle: 0, dark: 0 });
});

test('going back lays the page before over the open one', () => {
  expect(pose(-1, -0.01).angle).toBeLessThan(-80);
  expect(pose(-1, -1).angle).toBeCloseTo(0);
  expect(pose(0, -0.5)).toMatchObject({ shown: true, angle: 0 });
  expect(pose(1, -0.5).shown).toBe(false);
});

test('letting go turns when it went far or fast enough', () => {
  expect(letGo(0.4, 0)).toBe(1);
  expect(letGo(-0.4, 0)).toBe(-1);
  expect(letGo(0.1, 0)).toBe(0);
  expect(letGo(0.1, 2)).toBe(1);
  expect(letGo(-0.1, -2)).toBe(-1);
  // Pulled back at the end: a change of mind.
  expect(letGo(0.6, -2)).toBe(0);
  expect(letGo(0, 3)).toBe(0);
});

test('the last page gives only a little', () => {
  expect(give(-300, 400)).toBeGreaterThan(-64);
  expect(give(-300, 400)).toBeLessThan(0);
});
