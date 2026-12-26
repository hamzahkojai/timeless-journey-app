import { expect, test } from 'vitest';
import { SKINS, skinOf } from '../src/lib/skins';

test('every ready-made cover has a name, a colour the 3D book can read, and holes in order', () => {
  expect(Object.keys(SKINS).length).toBeGreaterThanOrEqual(15);
  expect(new Set(Object.values(SKINS).map((s) => s.name)).size).toBe(Object.keys(SKINS).length);
  for (const s of Object.values(SKINS)) {
    expect(s.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(s.bind.holes).toEqual([...s.bind.holes].sort((a, b) => a - b));
    expect(s.bind.holes.every((v) => v > 0 && v < 1)).toBe(true);
  }
});

test('a book without a style, or with one this version does not know, keeps its own cover', () => {
  expect(skinOf()).toBeUndefined();
  expect(skinOf('from-the-future')).toBeUndefined();
  expect(skinOf('constructor')).toBeUndefined();
});
