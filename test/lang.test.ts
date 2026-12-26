import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

beforeEach(async () => {
  vi.resetModules();
  (await import('../src/lib/lang')).speak('en');
});
afterEach(() => vi.resetModules());

test('dates, ages and waits are said in English', async () => {
  const { clock, longDate, weekday } = await import('../src/lib/dates');
  const at = new Date(2026, 4, 3, 15, 5).getTime();
  expect([weekday(at), longDate(at), clock(at)]).toEqual(['Sunday', '3 May 2026', '3:05 pm']);
  const { ageOn, shortAge } = await import('../src/lib/age');
  expect(ageOn('2024-04-01', at)).toBe('2 years 1 month');
  expect(ageOn('2026-05-02', at)).toBe('1 day');
  expect(ageOn('2025-05-03', at)).toBe('1 year 🎂');
  expect(shortAge('1990-04-01', at)).toBe('36 years');
  const { wait } = await import('../src/lib/letters');
  expect([wait('2026-05-04', at), wait('2026-05-13', at), wait('2028-06-03', at)]).toEqual(['Tomorrow', 'In 10 days', 'In 2 years 1 month']);
});

test('a ready-made first time follows the language, and the writer\'s own stays', async () => {
  const { firstName } = await import('../src/lib/firsts');
  expect(firstName({ face: '🦷', name: 'Gigi pertama' })).toBe('First tooth');
  expect(firstName({ face: '⭐', name: 'Panjat bukit' })).toBe('Panjat bukit');
});

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });
/** The code without its t(...) and amount(...) calls, comments and imports. */
function bare(code: string) {
  code = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(\/\/|import ).*$/gm, '');
  let out = '';
  for (let i = 0; i < code.length; ) {
    const call = /^(?:t|amount)\(/.exec(code.slice(i, i + 7));
    if (!call || /[\w.]/.test(code[i - 1] ?? '')) { out += code[i++]; continue; }
    let quote = '';
    for (let depth = 0; ; i++) {
      const c = code[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
      if (c === "'" || c === '"' || (c === '`')) quote = c;
      else if (c === '(') depth++;
      else if (c === ')' && !--depth) { i++; break; }
    }
  }
  return out;
}
test('no Malay is left outside t(), where English readers would see it', () => {
  // These hold Malay on purpose: word lists, example text, and pairs that are translated where they are used.
  const own = /lib[\\/](questions|sort|firsts|native-web|art|lang|relang|store|talk)\.ts$/;
  const malay = /(["'`>][^"'`<>\n]*)\b(yang|untuk|tak|dah|ni|gambar|entri|buku|surat|lagu|simpan|buang|pilih|tambah|tukar|tulis|kembali|hari|tarikh|belum|semua|telefon|kau|dengan|dalam)\b/i;
  const left = files('src').filter((f) => !own.test(f)).flatMap((f) => bare(readFileSync(f, 'utf8')).split('\n').filter((l) => malay.test(l)).map((l) => `${f}: ${malay.exec(l)![0].slice(-80)}`));
  // Ids, pairs that go through amount(), and the Malay half of the song ideas.
  expect(left.filter((l) => !/: '(entri|hari|lagu)$/.test(l))).toEqual([]);
});
