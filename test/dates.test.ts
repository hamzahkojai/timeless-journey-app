import { expect, test } from 'vitest';
import { clock, length, streak } from '../src/lib/dates';

const d = (day: number, h = 12) => new Date(2026, 11, day, h).getTime();
test('streak', () => {
  expect(streak([d(24), d(23), d(22), d(20)], d(24, 20))).toBe(3);
  expect(streak([d(23), d(22)], d(24, 8))).toBe(2);
  expect(streak([d(21)], d(24))).toBe(0);
});
test('clock and length', () => {
  expect(clock(d(1, 0))).toBe('12:00 pagi');
  expect(clock(d(1, 13))).toBe('1:00 tengah hari');
  expect(length(3_725_000)).toBe('1:02:05');
});
