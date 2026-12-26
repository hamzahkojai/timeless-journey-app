import { expect, test } from 'vitest';
import { cleanLink, Files, fromDayOne, fromJourney, plain } from '../src/lib/convert';

const staged = (name: string) => ({ name, id: 's', size: 1 });

test('Journey entry', () => {
  const j = {
    id: '1514764800000-3fd2a', date_journal: 1514764800000, date_modified: 1514764900000, text: '<p>Hari &amp; malam</p><p>Baris dua</p>', type: 'html',
    lat: 3.1478, lon: 101.6937, address: 'Dataran Merdeka', favourite: true, tags: ['keluarga'], photos: ['1514764800000-3fd2a-abc.jpg', 'hilang.jpg'], music_title: '', mood: 0,
  };
  const r = fromJourney(j, new Files([staged('1514764800000-3fd2a-abc.jpg')]), 'b')!;
  expect(r.entry).toMatchObject({ id: 'jn-1514764800000-3fd2a', at: 1514764800000, updatedAt: 1514764900000, text: 'Hari & malam\nBaris dua', fav: true, tags: ['keluarga'], place: { lat: 3.1478, lon: 101.6937, name: 'Dataran Merdeka' } });
  expect(r.files).toHaveLength(1);
  expect(r.missing).toBe(1);
});
test('Journey writes a huge number when there is no place', () => {
  expect(fromJourney({ date_journal: 1, lat: 1.7976931348623157e308, lon: 1.7976931348623157e308, address: '', text: '' }, new Files([]), 'b')!.entry.place).toBeUndefined();
});
test('Day One entry', () => {
  const j = { entries: [{ uuid: 'ABC', creationDate: '2026-03-14T08:25:10Z', text: '![](dayone-moment://X)\n\nPetang\\.', starred: true, photos: [{ md5: 'ff', type: 'jpeg' }], location: { latitude: 5.4, longitude: 100.3, localityName: 'George Town' } }] };
  const [r] = fromDayOne(j, new Files([staged('photos/ff.jpeg')]), 'b');
  expect(r.entry).toMatchObject({ id: 'd1-ABC', at: Date.UTC(2026, 2, 14, 8, 25, 10), text: 'Petang.', fav: true, place: { name: 'George Town' } });
  expect(r.files[0].staged.name).toBe('photos/ff.jpeg');
});
test('plain text', () => {
  expect(plain('a<br>b&#39;s &#x1F600; &unknown;')).toBe("a\nb's 😀 &unknown;");
  expect(plain('<ul><li>satu</li><li>dua</li></ul>')).toBe('• satu\n• dua');
});
test('links', () => {
  expect(cleanLink('youtu.be/abc')?.url).toBe('https://youtu.be/abc');
  expect(cleanLink('javascript:alert(1)')).toBeUndefined();
  expect(cleanLink('dua perkataan')).toBeUndefined();
});
