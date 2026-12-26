import { expect, test } from 'vitest';
import { Pdf } from '../src/lib/pdf';
import { rowsOf } from '../src/lib/print';
import type { Media } from '../src/lib/types';

const pic = (id: string, w: number, h: number): Media => ({ id, kind: 'image', file: id, w, h });

test('photos fill the width in rows and never overlap', () => {
  const rows = rowsOf([pic('a', 4000, 3000), pic('b', 3000, 4000), pic('c', 1000, 1000), pic('d', 9000, 1000), pic('e', 100, 900)], 1200);
  expect(rows.flat().map((b) => b.m.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  let floor = 0;
  for (const r of rows) {
    expect(r[0].y).toBeGreaterThanOrEqual(floor);
    r.forEach((b, i) => {
      expect(b.x).toBeGreaterThanOrEqual(-0.01);
      expect(b.x + b.w).toBeLessThanOrEqual(1200.01);
      if (i) expect(b.x).toBeGreaterThan(r[i - 1].x + r[i - 1].w);
    });
    floor = r[0].y + r[0].h;
  }
  expect(rowsOf([pic('t', 1000, 2000)], 1200)[0][0].h).toBe(1000);
});

test('every object in the file is where its table says', async () => {
  const got: number[] = [];
  const pdf = new Pdf(async (b) => { got.push(...b); });
  await pdf.start();
  await pdf.page({ paint: [1, 0, 0], photos: [], said: [{ text: 'Hai (kau) 😊 \\', x: 10, y: 20, size: 10, w: 60 }] });
  await pdf.page({ photos: [], said: [] });
  const size = await pdf.end('Cerita 😊');
  const file = String.fromCharCode(...got);
  expect(file.length).toBe(size);
  const from = +file.match(/startxref\n(\d+)/)![1];
  expect(file.slice(from, from + 4)).toBe('xref');
  const spots = [...file.slice(from).matchAll(/(\d{10}) 00000 n /g)].map((m) => +m[1]);
  spots.forEach((s, i) => expect(file.slice(s).startsWith(`${i + 1} 0 obj`)).toBe(true));
  expect(file).toContain('(Hai \\(kau\\)  \\\\)');
  expect(file).toContain('/Count 2');
});
