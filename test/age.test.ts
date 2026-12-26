import { expect, test } from 'vitest';
import { ageOn, nextBirthday, shortAge } from '../src/lib/age';
import { isLate } from '../src/lib/auto';

const on = (birth: string, y: number, m: number, d: number, h = 12) => ageOn(birth, new Date(y, m - 1, d, h).getTime());

test('age on a day', () => {
  expect(on('2024-03-10', 2024, 3, 9)).toBeUndefined();
  expect(on('2024-03-10', 2024, 3, 10, 0)).toBe('hari lahir 🎂');
  expect(on('2024-03-10', 2024, 3, 22)).toBe('12 hari');
  expect(on('2024-03-10', 2024, 4, 10)).toBe('1 bulan');
  expect(on('2024-03-10', 2024, 8, 25)).toBe('5 bulan 15 hari');
  expect(on('2024-03-10', 2025, 3, 9, 23)).toBe('11 bulan 27 hari');
  expect(on('2024-03-10', 2025, 3, 10)).toBe('genap 1 tahun 🎂');
  expect(on('2024-03-10', 2025, 3, 20)).toBe('1 tahun');
  expect(on('2024-03-10', 2026, 12, 25)).toBe('2 tahun 9 bulan');
  expect(on('', 2026, 1, 1)).toBeUndefined();
});

test('age when a month is too short for the birthday', () => {
  expect(on('2025-01-31', 2025, 2, 28)).toBe('1 bulan');
  expect(on('2025-01-31', 2025, 3, 1)).toBe('1 bulan 1 hari');
  expect(on('2024-02-29', 2025, 2, 28)).toBe('genap 1 tahun 🎂');
});

test('a backup that is late or broken is noticed', () => {
  const now = Date.now();
  const a = { on: true, place: '', cloud: true, wifi: true, days: 7, ok: now - 8 * 864e5, size: 0, entries: 0 };
  expect(isLate(a, now)).toBe(false);
  expect(isLate({ ...a, ok: now - 13 * 864e5 }, now)).toBe(true);
  expect(isLate({ ...a, error: 'x' }, now)).toBe(true);
  expect(isLate({ ...a, on: false, ok: 0 }, now)).toBe(false);
});

test('short ages and birthdays', () => {
  const at = new Date(2026, 11, 25, 9).getTime();
  expect(shortAge('2026-03-23', at)).toBe('9 bulan 2 hari');
  expect(shortAge('2024-03-10', at)).toBe('2 tahun 9 bulan');
  expect(shortAge('1965-12-25', at)).toBe('61 tahun');
  expect(shortAge('2027-01-01', at)).toBeUndefined();
  expect(nextBirthday('1965-12-25', at)).toEqual({ days: 0, age: 61 });
  expect(nextBirthday('1997-12-24', at)).toEqual({ days: 364, age: 30 });
  expect(nextBirthday('2026-12-25', at)).toEqual({ days: 365, age: 1 });
  expect(nextBirthday('2024-02-29', at)).toEqual({ days: 65, age: 3 });
});
