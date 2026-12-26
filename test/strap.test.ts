import { expect, test } from 'vitest';
import { strapOf, skinOf, SKINS } from '../src/lib/skins';
import { PIECES, pull } from '../src/lib/strap';

const W = 300, H = 400;
/** Where the top and the bottom of a piece are, sideways, at one step. */
const ends = (i: number, step: number) => {
  const [, x, a] = String(pull(i, W, H)[step].transform).match(/translateX\((.+?)px\) skewX\((.+?)rad\)/)!.map(Number);
  const half = (Math.tan(a) * H) / PIECES / 2;
  return [x - half, x + half];
};

test('the pieces of the elastic stay joined while it is pulled off', () => {
  for (let step = 0; step < pull(0, W, H).length; step++) for (let i = 1; i < PIECES; i++) expect(ends(i, step)[0]).toBeCloseTo(ends(i - 1, step)[1], 1);
});

test('the elastic starts in its place and ends out of sight', () => {
  const all = pull(3, W, H);
  expect(all[0]).toMatchObject({ offset: 0, opacity: 1 });
  expect(ends(3, 0).map((v) => v + 0)).toEqual([0, 0]);
  expect(all[all.length - 1]).toMatchObject({ offset: 1, opacity: 0 });
});

test('every cover has an elastic of another colour than itself', () => {
  for (const [style, s] of Object.entries(SKINS)) {
    expect(skinOf(style)).toBe(s);
    expect(strapOf({ style, color: s.color })).toMatch(/^#[0-9a-f]{6}$/);
    expect(strapOf({ style, color: s.color })).not.toBe(s.color);
  }
});
