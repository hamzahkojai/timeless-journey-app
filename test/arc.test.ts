import { expect, test } from 'vitest';
import { arc, poseAt, quad } from '../src/lib/arc';

const from = { x: 200, y: 600, s: 0.3, r: -7 }, to = { x: 100, y: 250 }, size = { w: 160, h: 140 };

test('a picture leaves from the folder and lands flat at full size', () => {
  const { poses } = arc(from, to, size, 620, 300);
  expect(poses[0]).toMatchObject({ x: 200, y: 600, s: 0.3, r: -7 });
  const end = poses.at(-1)!;
  for (const [k, v] of Object.entries({ ...to, s: 1, r: 0, tilt: 0 })) expect(end[k as keyof typeof end]).toBeCloseTo(v, 6);
});

test('it passes the front only when it is clear of it, also on the way to a place lower down', () => {
  for (const y of [120, 700]) {
    const { poses, pass } = arc(from, { x: 300, y }, size, 610, 400);
    const p = poses[Math.round(pass * 40)];
    expect(pass).toBeLessThan(0.5);
    expect(p.y + (p.s * size.h) / 2).toBeLessThan(610);
  }
});

test('the way back ends in the folder, behind its front', () => {
  const { poses, pass } = arc(from, to, size, 620, 300, true);
  expect(poses.at(-1)).toMatchObject({ s: 0.3, r: -7 });
  expect(poses[0].x).toBeCloseTo(100, 6);
  expect(pass).toBeGreaterThan(0.5);
  expect(pass).toBeLessThan(1);
});

test('it moves without a jump', () => {
  const { poses } = arc(from, to, size, 620, 300);
  const steps = poses.slice(1).map((p, i) => Math.hypot(p.x - poses[i].x, p.y - poses[i].y));
  expect(Math.max(...steps)).toBeLessThan(60);
  expect(poseAt(from, to, 300, 0.5).y).toBeLessThan(600);
});

test('a flat box is laid over four corners', () => {
  const pts = [{ x: 3, y: 5 }, { x: 158, y: -2 }, { x: 155, y: 144 }, { x: 1, y: 137 }];
  const m = quad(160, 140, pts);
  const at = (x: number, y: number) => { const w = m[3] * x + m[7] * y + m[15]; return { x: (m[0] * x + m[4] * y + m[12]) / w, y: (m[1] * x + m[5] * y + m[13]) / w }; };
  [[0, 0], [160, 0], [160, 140], [0, 140]].forEach(([x, y], i) => { expect(at(x, y).x).toBeCloseTo(pts[i].x, 6); expect(at(x, y).y).toBeCloseTo(pts[i].y, 6); });
});
