import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { onLeft, pageWidth } from '../src/lib/bend';
import { findEmoji, insideRef, moves, readEmoji, readGifs } from '../src/lib/gifs';
import { PACKS } from '../src/lib/stickers';
import type { Media, Placed } from '../src/lib/types';

const all = readEmoji(readFileSync('src/assets/moving-emoji.txt', 'utf8'));
const faces = (q: string) => findEmoji(all, q, 40).map((e) => e.face);

test('finds animated emoji in both languages, the ones in the app first', () => {
  expect(faces('laughing')).toContain('😂');
  expect(faces('happy')).toContain('🥳');
  expect(faces('kucing')).toContain('🐱');
  expect(faces('gelak')).toContain('🤣');
  expect(faces('  ')).toEqual([]);
  expect(faces('zzzzz')).toEqual([]);
  expect(insideRef(findEmoji(all, 'laughing')[0])).toBeTruthy();
});

test('knows every animated emoji that ships with the app', () => {
  const codes = new Set(all.map((e) => `gif/${e.code}`));
  expect(PACKS.find((p) => p.id === 'gif')!.refs.filter((r) => !codes.has(r))).toEqual([]);
});

test('reads what KLIPY answers, in its order, and leaves out what has no picture', () => {
  const file = (n: string) => ({ md: { gif: { url: `https://static.klipy.com/${n}.gif`, width: 300, height: 200 }, webp: { url: `https://static.klipy.com/${n}.webp`, width: 300, height: 200 } }, sm: { webp: { url: `https://static.klipy.com/${n}-s.webp`, width: 150, height: 100 } } });
  const json = { result: true, data: { data: [{ slug: 'b', title: 'B', type: 'gif', file: file('b') }, { type: 'ad', content: '<b>' }, { slug: 'a', file: file('a') }, { slug: 'm', file: { hd: { png: { url: 'https://static.klipy.com/m.png' } } } }], has_next: true } };
  const r = readGifs(json, 'gifs');
  expect(r.more).toBe(true);
  expect(r.list.map((x) => x.id)).toEqual(['b', 'a', 'm']);
  expect(r.list[0].web).toEqual({ url: 'https://static.klipy.com/b.webp', w: 300, h: 200, flat: true });
  expect(r.list[0].small.url).toContain('b-s.webp');
  expect(readGifs(json, 'stickers').list[0].web.flat).toBeUndefined();
  expect(readGifs({ result: false }, 'gifs')).toEqual({ list: [], more: false });
});

test('tells moving stickers from still ones', () => {
  const p = (x: Partial<Placed>) => moves({ id: 'x', type: 'photo', ref: 'r', x: 0, y: 0, s: 1, r: 0, ...x });
  const m = (file: string) => ({ id: 'm', kind: 'image', file }) as Media;
  expect(p({ media: m('a.gif') })).toBe(true);
  expect(p({ media: m('a.jpg') })).toBe(false);
  expect(p({ type: 'pack', ref: 'gif/1f602' })).toBe(true);
  expect(p({ type: 'pack', ref: '3d/1f602' })).toBe(false);
  expect(p({ web: { url: 'https://x/y.webp', w: 1, h: 1 } })).toBe(true);
});

test('a point on the left page is found on the screen', () => {
  const w = 412, h = 560, tall = 1.6, px = pageWidth(w, h, tall).open;
  const mid = onLeft(w, h, tall, 1000, 800);
  expect(mid.x).toBeCloseTo(w / 2);
  expect(mid.y).toBeCloseTo(h / 2);
  expect(onLeft(w, h, tall, 0, 800).x).toBeCloseTo(w / 2 - px);
  expect(onLeft(w, h, tall, 500, 0).y).toBeLessThan(h / 2 - px * 0.75);
});
