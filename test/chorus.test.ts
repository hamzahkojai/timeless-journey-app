import { expect, test } from 'vitest';
import { BARS, findBest } from '../src/lib/chorus';

const RATE = 11025;
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
/** Two seconds for each chord, played on three notes. */
const part = (chords: number[][], volume: number) => {
  const x = new Float32Array(chords.length * 2 * RATE);
  chords.forEach((c, i) => {
    for (let t = 0; t < 2 * RATE; t++) for (const n of c) x[i * 2 * RATE + t] += volume * 0.2 * (Math.sin((2 * Math.PI * hz(n) * t) / RATE) + 0.4 * Math.sin((4 * Math.PI * hz(n) * t) / RATE));
  });
  return x;
};
const C = [60, 64, 67], G = [55, 59, 62], A = [57, 60, 64], F = [53, 57, 60], D = [50, 53, 57], E = [52, 55, 59], B = [58, 62, 65];
const join = (all: Float32Array[]) => {
  const x = new Float32Array(all.reduce((n, a) => n + a.length, 0));
  all.reduce((at, a) => (x.set(a, at), at + a.length), 0);
  return x;
};

test('starts at the first chorus, not the intro', () => {
  const intro = part([C, C, A, A, C, C, A, A, C, C], 0.3); // 20 s
  const chorus = part([F, G, C, A, F, G, E, A, F, G], 1); // 20 s
  const song = join([intro, part([A, D, E, D, A, E, D, D, E, A], 0.5), chorus, part([D, B, E, A, B, D, A, E, B, D], 0.5), chorus, part([E, E, D, B, A], 0.4)]);
  const r = findBest(song);
  expect(Math.abs(r.start - 40)).toBeLessThan(2);
  expect(r.wave).toHaveLength(BARS);
});

test('leaves short and silent files alone', () => {
  expect(findBest(part([C, G], 1)).start).toBe(0);
  expect(Number.isFinite(findBest(new Float32Array(RATE * 90)).start)).toBe(true);
});
