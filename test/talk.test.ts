import { expect, test } from 'vitest';
import { join } from '../src/lib/talk';

test('pieces of speech are joined with one space', () => {
  expect(join('', ' Tadi aku pergi pantai.')).toBe('Tadi aku pergi pantai.');
  expect(join('Tadi aku pergi pantai.', 'Best gila.')).toBe('Tadi aku pergi pantai. Best gila.');
  expect(join('Tadi\n', 'Best gila.')).toBe('Tadi\nBest gila.');
  expect(join('Tadi', '  ')).toBe('Tadi');
});
