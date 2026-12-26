import { expect, test } from 'vitest';
import { after, birthdayAt, daysTo, sorted, stateOf, wait } from '../src/lib/letters';
import type { Letter } from '../src/lib/types';

const now = new Date(2026, 11, 25, 23, 50).getTime();
const letter = (id: string, day: string, more: Partial<Letter> = {}): Letter => ({ id, to: '', text: 'x', media: [], day, sealedAt: 1, createdAt: 1, updatedAt: 1, ...more });

test('a letter opens on its day and not a minute before', () => {
  expect(stateOf(letter('a', '2026-12-26'), now)).toBe('locked');
  expect(stateOf(letter('a', '2026-12-26'), now + 11 * 60_000)).toBe('here');
  expect(stateOf(letter('a', '2026-12-26', { sealedAt: undefined }), now)).toBe('draft');
  expect(stateOf(letter('a', '2026-12-20', { openedAt: 5 }), now)).toBe('read');
});
test('days are counted by the calendar', () => {
  expect(daysTo('2026-12-26', now)).toBe(1);
  expect(wait('2026-12-26', now)).toBe('Esok');
  expect(wait('2027-01-24', now)).toBe('30 hari lagi');
  expect(wait(after(12, now), now)).toBe('1 tahun lagi');
  expect(wait(after(120, now), now)).toBe('10 tahun lagi');
  expect(wait('2027-03-24', now)).toBe('2 bulan lagi');
  expect(wait('2028-06-25', now)).toBe('1 tahun 6 bulan lagi');
  expect(after(2, new Date(2026, 11, 31).getTime())).toBe('2027-02-28');
});
test('only birthdays still to come are offered', () => {
  const k = { id: 'k', name: 'K', birth: '2020-12-25' };
  expect(birthdayAt(k, 6, now)).toBeUndefined();
  expect(birthdayAt(k, 7, now)).toBe('2027-12-25');
});
test('what has arrived comes first, then the next to come', () => {
  const all = [letter('later', '2030-01-01'), letter('read', '2026-01-01', { openedAt: 9 }), letter('soon', '2027-01-01'), letter('here', '2026-12-25')];
  expect(sorted(Object.fromEntries(all.map((l) => [l.id, l])), now).map((l) => l.id)).toEqual(['here', 'soon', 'later', 'read']);
});
