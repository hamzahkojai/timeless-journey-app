import { expect, test } from 'vitest';
import { hhmm, minutesOf, promptsFrom, timesOf } from '../src/lib/remind';

const at = (p: object) => timesOf({ on: true, hour: 21, minute: 0, ...p }).map(hhmm);

test('reminder times', () => {
  expect(at({})).toEqual(['21:00']);
  expect(at({ every: 0, minute: 30 })).toEqual(['21:30']);
  expect(at({ every: 4 })).toEqual(['09:00', '13:00', '17:00', '21:00']);
  expect(at({ every: 4, until: 21 * 60 })).toHaveLength(4);
  expect(at({ every: 4, allNight: true })).toEqual(['09:00', '13:00', '17:00', '21:00', '01:00', '05:00']);
  expect(at({ every: 4, from: 21 * 60, until: 5 * 60 })).toEqual(['21:00', '01:00', '05:00']);
  expect(at({ every: 1, from: 30, allNight: true })).toHaveLength(24);
  expect(at({ every: 2, from: 600, until: 600 })).toEqual(['10:00']);
  expect(minutesOf('')).toBeUndefined();
  expect(minutesOf('07:05')).toBe(425);
});

test('reminder questions leave out the answered ones and keep the writer\'s own', () => {
  const [first] = promptsFrom(40, new Set());
  const list = promptsFrom(40, new Set([first]), ['Soalan aku']);
  expect(list).not.toContain(first);
  expect(list).toContain('Soalan aku');
  expect(new Set(list).size).toBe(list.length);
});
