import { expect, test, vi } from 'vitest';

vi.mock('../src/assets/icon.webp', () => ({ default: '' }));
vi.stubGlobal('Audio', class {});
const { choose } = await import('../src/lib/film');
const shot = (e: string, n: number) => ({ key: e + n, e: { id: e } }) as never;

test('every entry gets a scene before a busy day gets its second', () => {
  const busy = Array.from({ length: 30 }, (_, i) => shot('a', i));
  const got = choose([...busy, shot('b', 0), shot('c', 0)], 6);
  expect(got).toEqual(['a0', 'b0', 'c0', 'a1', 'a2', 'a3']);
});
test('a month with too many entries is spread over the whole month', () => {
  const got = choose(Array.from({ length: 40 }, (_, i) => shot(`e${i}-`, 0)), 10);
  expect(got).toHaveLength(10);
  expect(got[0]).toBe('e0-0');
  expect(got[9]).toBe('e36-0');
});
