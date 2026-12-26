import { expect, test } from 'vitest';
import { cover, PALETTES } from '../src/lib/look';
import { ALL_PROMPTS, answered, PACKS, question, unanswered } from '../src/lib/prompts';
import { WAS } from '../src/lib/questions';

const INK = { dark: '#f8f1e4', light: '#1a2c40' };
type Rgb = [number, number, number];
const light = (c: Rgb) => c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: Rgb, b: Rgb) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
const mix = (a: Rgb, b: Rgb, k: number) => a.map((v, i) => v * (1 - k) + b[i] * k) as Rgb;
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;

test('main text keeps a contrast of 7 to 1 over any photo', () => {
  for (const spot of [[255, 255, 255], [0, 0, 0], [255, 120, 0], [20, 60, 200]] as Rgb[]) {
    expect(contrast(mix(spot, [0, 0, 0], cover([spot], '#000000', true)), hex(INK.dark))).toBeGreaterThan(7);
    for (const p of PALETTES) expect(contrast(mix(spot, hex(p.light[0]), cover([spot], p.light[0], false)), hex(INK.light))).toBeGreaterThan(7);
  }
});

test('no question comes back before all have been asked', () => {
  const seen = new Set(Array.from({ length: ALL_PROMPTS.length }, (_, i) => question(i + 500)));
  expect(seen.size).toBe(ALL_PROMPTS.length);
  expect(ALL_PROMPTS.length).toBeGreaterThan(800);
  expect(Math.max(...ALL_PROMPTS.map((q) => q.length))).toBeLessThan(110);
});

test('own questions join in, and packs can be left out', () => {
  expect(question(4, ['Soalan aku'])).toBe('Soalan aku');
  const only = PACKS.slice(1).map((p) => p.id);
  for (let i = 0; i < 40; i++) expect(PACKS[0].prompts).toContain(question(i, [], only));
});

test('an answered question gives way to the next one without an answer', () => {
  const done = new Set([question(10), question(11)]);
  expect(unanswered(10, done)).toBe(12);
  expect(unanswered(12, done)).toBe(12);
  expect(unanswered(7, new Set(ALL_PROMPTS))).toBe(7);
});

test('every Malay question points to an English one that exists', () => {
  const gone = Object.entries(WAS).filter(([malay, english]) => !malay || !ALL_PROMPTS.includes(english));
  expect(gone).toEqual([]);
  const done = answered([{ prompt: 'Apa jenis kawan kau pada orang lain?' }, {}, { prompt: 'Soalan aku' }]);
  expect(done.has('What kind of friend are you?') && done.has('Soalan aku')).toBe(true);
});
