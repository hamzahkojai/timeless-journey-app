import { expect, test } from 'vitest';
import { wrap } from '../src/lib/card';

const size = (s: string) => [...s].length;

test('text is broken at words, and new lines are kept', () => {
  expect(wrap('satu dua tiga empat', 8, size)).toEqual(['satu dua', 'tiga', 'empat']);
  expect(wrap('satu\n\ndua', 8, size)).toEqual(['satu', '', 'dua']);
  expect(wrap('', 8, size)).toEqual([]);
});
test('a word longer than the line is cut and nothing is lost', () => {
  const lines = wrap('ya abcdefghijklmnopqrst', 6, size);
  expect(lines.every((l) => size(l) <= 6)).toBe(true);
  expect(lines.join('')).toBe('yaabcdefghijklmnopqrst');
});
