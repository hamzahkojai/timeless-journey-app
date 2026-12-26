import { expect, test } from 'vitest';
import { fromExif, fromName, tidy, whenMade, whereMade } from '../src/lib/when';

const at = (y: number, m: number, d: number, h = 0, mi = 0, s = 0) => new Date(y, m - 1, d, h, mi, s).getTime();
const raw = (x: object) => ({ id: 'a', kind: 'image' as const, file: 'a.jpg', ...x });

test('camera time wins over everything else', () => {
  expect(whenMade(raw({ exifDate: '2026:12:23 16:25:10', name: 'IMG_20200101_000000.jpg', modified: at(2026, 12, 24) }))).toEqual({ at: at(2026, 12, 23, 16, 25, 10), source: 'photo' });
});
test('empty camera dates are ignored', () => {
  expect(fromExif('0000:00:00 00:00:00')).toBeNaN();
  expect(whenMade(raw({ exifDate: '0000:00:00 00:00:00', modified: at(2026, 1, 2) }))?.source).toBe('file');
});
test('video time is UTC, and the 1904 default is ignored', () => {
  expect(whenMade(raw({ videoDate: '20260314T082510.000Z' }))?.at).toBe(Date.UTC(2026, 2, 14, 8, 25, 10));
  expect(whenMade(raw({ videoDate: '19040101T000000.000Z' }))).toBeUndefined();
});
test('names from phones and chat apps', () => {
  expect(fromName('IMG_20261223_162510.jpg')).toEqual({ at: at(2026, 12, 23, 16, 25, 10), timed: true });
  expect(fromName('20261223_162510(0).jpg').at).toBe(at(2026, 12, 23, 16, 25, 10));
  expect(fromName('Screenshot_2026-12-23-16-25-10-123.png').at).toBe(at(2026, 12, 23, 16, 25, 10));
  expect(fromName('IMG-20261018-WA0007.jpg')).toEqual({ at: at(2026, 10, 18, 12), timed: false });
  expect(fromName('1798121731894.jpeg').at).toBe(1798121731894);
  expect(fromName('DSC_0042.jpg').at).toBeNaN();
  expect(fromName('99999999.jpg').at).toBeNaN();
});
test('a WhatsApp photo takes its hour from the file, on the same day only', () => {
  const name = 'IMG-20261018-WA0007.jpg';
  expect(whenMade(raw({ name, modified: at(2026, 10, 18, 20, 5) }))?.at).toBe(at(2026, 10, 18, 20, 5));
  expect(whenMade(raw({ name, modified: at(2026, 12, 1) }))?.at).toBe(at(2026, 10, 18, 12));
});
test('places', () => {
  expect(whereMade(raw({ lat: 3.1478, lon: 101.6937 }))).toEqual({ lat: 3.1478, lon: 101.6937 });
  expect(whereMade(raw({ videoLocation: '+03.1478+101.6937/' }))).toEqual({ lat: 3.1478, lon: 101.6937 });
  expect(whereMade(raw({ lat: 0, lon: 0 }))).toBeUndefined();
});
test('tidy drops raw fields', () => {
  expect(Object.keys(tidy(raw({ exifDate: '2026:12:23 16:25:10', name: 'x.jpg' }))).sort()).toEqual(['at', 'file', 'id', 'kind', 'name']);
});
