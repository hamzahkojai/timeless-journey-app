import { existsSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { backdrop, choose, MINE, place, THEMES, type Page } from '../src/lib/deco';
import { dice } from '../src/lib/leafart';
import { PACKS, packUrl } from '../src/lib/stickers';
import type { Media } from '../src/lib/types';

test('every sticker of every pack is in the app, and every cut one is in a pack', () => {
  const refs = PACKS.flatMap((p) => p.refs);
  expect(refs.filter((r) => !packUrl(r) || !existsSync(`public/${packUrl(r)}`))).toEqual([]);
  expect(readdirSync('public/stickers/cut').map((f) => `cut/${f.replace('.webp', '')}`).filter((r) => !refs.includes(r))).toEqual([]);
  expect(THEMES.filter((x) => x.refs.length < 8).map((x) => x.id)).toEqual([]);
});

test('a page keeps its stickers until others are asked for, and none comes twice', () => {
  const at = (seed: string) => choose({ much: 3 }, [], 'right', dice(seed));
  expect(at('a0')).toEqual(at('a0'));
  expect(at('a0')).not.toEqual(at('a1'));
  expect(new Set(at('a0')).size).toBe(8);
});

test('follows the choice of the book', () => {
  const mine = [{ id: 'x', kind: 'image', file: 'x.png' }, { id: 'y', kind: 'image', file: 'y.png' }] as Media[];
  expect(choose({ much: 0 }, mine, 'left', dice('a'))).toEqual([]);
  expect(choose({ themes: [MINE], much: 3 }, mine, 'right', dice('a')).sort()).toEqual(['mine/x', 'mine/y']);
  expect(choose({ themes: [MINE] }, [], 'right', dice('a'))).toEqual([]);
  expect(choose({ themes: ['laut'] }, mine, 'right', dice('a')).every((r) => THEMES.find((x) => x.id === 'laut')!.refs.includes(r))).toBe(true);
});

test('a sticker stays off the words and inside the page', () => {
  const page: Page = { room: { x: 0, y: 0, w: 900, h: 1800 }, words: [{ x: 0, y: 0, w: 900, h: 1300 }], photos: [], stuck: [] };
  for (let i = 0; i < 30; i++) {
    const b = place(page, 0.7, 480, 120, dice(`s${i}`))!;
    expect(b.y).toBeGreaterThan(1280);
    expect(b.y + b.h).toBeLessThanOrEqual(1800);
  }
  expect(place({ ...page, words: [page.room] }, 1, 480, 120, dice('a'))).toBeUndefined();
});

test('cuts away a plain background, and leaves a photo whole', () => {
  const w = 40, h = 40, px = new Uint8ClampedArray(w * h * 4).fill(255);
  const paint = (x: number, y: number, c: number[]) => c.forEach((v, k) => { px[(y * w + x) * 4 + k] = v; });
  for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) paint(x, y, [200, 30, 40]);
  // White inside the drawing belongs to it.
  paint(20, 20, [255, 255, 255]);
  // A speck beside it goes too.
  paint(35, 35, [90, 90, 90]);
  const out = backdrop(px, w, h)!;
  expect([out[0], out[20 * w + 20], out[15 * w + 15], out[35 * w + 35]]).toEqual([1, 0, 0, 1]);
  for (let i = 0; i < w * h; i++) paint(i % w, Math.floor(i / w), [(i * 37) % 255, (i * 91) % 255, (i * 13) % 255]);
  expect(backdrop(px, w, h)).toBeUndefined();
});
