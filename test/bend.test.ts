import { expect, test } from 'vitest';
import { angle, closedBox, landing, reach, turned } from '../src/lib/bend';

test('a leaf lies flat on either side of its page', () => {
  expect(turned(3, 2)).toBe(0);
  expect(turned(3, 3)).toBe(1);
  expect(turned(0, -1)).toBe(0);
  expect(turned(0, 0, 4)).toBe(1);
  for (const curl of [-1, 1]) {
    expect(reach(0, curl).hi).toBeCloseTo(1);
    expect(reach(1, curl).lo).toBeCloseTo(-1);
  }
});

test('the edge goes first in the direction of the turn, and the paper never goes through the table', () => {
  expect(angle(1, 0.4, 0.9)).toBeGreaterThan(angle(0, 0.4, 0.9));
  expect(angle(1, 0.4, -0.9)).toBeLessThan(angle(0, 0.4, -0.9));
  for (let t = 0; t <= 1; t += 0.05) for (let s = 0; s <= 1; s += 0.1) {
    expect(angle(s, t, 0.95)).toBeGreaterThanOrEqual(0);
    expect(angle(s, t, 0.95)).toBeLessThanOrEqual(Math.PI + 1e-9);
  }
});

test('several leaves stand up while the slider is held', () => {
  const up = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((j) => { const t = turned(j, 5, 4.2); return t > 0 && t < 1; });
  expect(up.length).toBeGreaterThanOrEqual(4);
});

test('letting go', () => {
  expect(landing(2, 2.3, 0, 9)).toBe(2);
  expect(landing(2, 2.6, 0, 9)).toBe(3);
  expect(landing(2, 2.2, 1.5, 9)).toBe(3);
  expect(landing(2, 2.9, 12, 9)).toBeGreaterThan(3);
  expect(landing(0, -0.4, -2, 9)).toBe(-1);
  expect(landing(9, 9, 3, 9)).toBe(9);
});

test('the closed book lies inside its canvas, on phones of any shape', () => {
  for (const [w, h] of [[360, 330], [390, 500], [412, 620], [844, 320]]) {
    const b = closedBox(w, h);
    expect(b.x).toBeGreaterThan(0);
    expect(b.y).toBeGreaterThan(0);
    expect(b.x + b.w).toBeLessThan(w);
    expect(b.y + b.h).toBeLessThan(h);
  }
});
