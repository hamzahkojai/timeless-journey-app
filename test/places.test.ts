import { readFileSync } from 'node:fs';
import { decompress } from 'fzstd';
import { expect, test } from 'vitest';
import { around, asPlace, find, mallAt, readFound, unpack } from '../src/lib/places';

const a = unpack(decompress(new Uint8Array(readFileSync('src/assets/places.zst'))));
const klcc = { lat: 3.158, lon: 101.7117 };

test('the file opens whole', () => {
  expect(a.names.length).toBeGreaterThan(200_000);
  expect([a.lat.length, a.kind.length, a.plain.length]).toEqual([a.names.length, a.names.length, a.names.length]);
  expect(a.town.reduce((x, y) => Math.max(x, y))).toBeLessThan(a.towns.length);
  expect(a.kind.every((k) => k % 64 < 11)).toBe(true);
});

test('inside a mall, the mall comes first', () => {
  expect(around(a, klcc.lat, klcc.lon)[0].name).toMatch(/Suria KLCC/i);
  expect(mallAt(a, klcc.lat, klcc.lon)?.name).toMatch(/Suria KLCC/i);
  expect(mallAt(a, 4.6, 102.4)).toBeUndefined();
});

test('a search finds a mall by its name, its kind and its town', () => {
  const first = (q: string, at?: typeof klcc) => find(a, q, at)[0];
  expect(first('suria klcc').name).toMatch(/Suria KLCC/i);
  expect(first('sunway pyramid').name).toBe('Sunway Pyramid');
  expect(first('paradigm mall petaling')).toMatchObject({ town: 'Petaling Jaya', kind: 'mall' });
  expect(first('mall vivocity').name).toBe('VivoCity');
  expect(find(a, 'qwxzqwxz')).toEqual([]);
  expect(find(a, ' ')).toEqual([]);
});

test('of two places with the same name, the nearer one comes first', () => {
  const [one] = find(a, 'aeon mall', { lat: 5.38, lon: 100.4 });
  expect(one.far).toBeLessThan(60_000);
});

test('the town is added once', () => {
  const s = { name: 'Aman Central', town: 'Alor Setar', kind: 'mall' as const, big: true, lat: 6, lon: 100 };
  expect(asPlace(s).name).toBe('Aman Central, Alor Setar');
  expect(asPlace({ ...s, name: 'Pasar Alor Setar' }).name).toBe('Pasar Alor Setar');
});

test('house numbers and map codes are not names', () => {
  const at = { lat: 1, lon: 2 };
  expect(readFound([{ ...at, name: '33', address: 'Mall Contoh, 33, Jalan Besar, Ipoh' }], 'mall')[0].name).toBe('Mall Contoh');
  expect(readFound([{ ...at, name: 'F2XP+8Q', address: '12, Jalan Besar, Ipoh' }], 'x')[0].name).toBe('Jalan Besar');
  expect(readFound([{ ...at, name: 'Tokyo Tower' }, { ...at, name: 'Tokyo Tower' }], 'x')).toHaveLength(1);
});
