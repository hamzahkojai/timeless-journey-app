import { expect, test } from 'vitest';
import { discs } from '../src/lib/songs';
import { inkOn, strongest } from '../src/lib/tint';
import type { Entry, Song } from '../src/lib/types';

const entry = (id: string, ...songs: Song[]) => ({ id, songs }) as Entry;
const file = (name: string, duration: number) => ({ id: name, kind: 'audio' as const, file: name, duration });

test('one record for a song that is in several entries', () => {
  const r = discs([entry('b', { title: 'Hujan  Petang', artist: 'Ana', media: file('2.mp3', 9) }), entry('a', { title: 'hujan petang', artist: 'ana', media: file('1.mp3', 9) }, { title: 'Lain' })]);
  expect(r.map((d) => [d.song.title, d.entries.map((e) => e.id)])).toEqual([['Hujan  Petang', ['b', 'a']], ['Lain', ['a']]]);
});

test('files without a singer are told apart by their length', () => {
  expect(discs([entry('a', { title: 'Lagu', media: file('1.mp3', 9) }, { title: 'Lagu', media: file('2.mp3', 12) })])).toHaveLength(2);
});

test('a copy that can be heard wins, and one entry counts once', () => {
  const [d] = discs([entry('a', { title: 'X', artist: 'Y' }, { title: 'X', artist: 'Y', preview: 'p' })]);
  expect(d.song.preview).toBe('p');
  expect(d.entries).toHaveLength(1);
});

test('the colour of a cover', () => {
  const px = (...c: number[][]) => c.flatMap((x) => [...x, 255]);
  expect(strongest(px([20, 20, 20], [20, 20, 20], [220, 40, 40], [220, 40, 40]))).toBe('#dc2828');
  expect(strongest(px([255, 255, 255]))).toBe('#dbdbdb');
  expect(inkOn(strongest(px([0, 0, 0])))).toBe('#fff8ea');
  expect(inkOn('#f2c979')).toBe('#1a2434');
});
