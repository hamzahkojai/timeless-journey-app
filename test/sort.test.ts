import { expect, test } from 'vitest';
import { folderFor, oembed, readHead } from '../src/lib/sort';
import type { Folder, Item } from '../src/lib/types';

const link = (url: string, title?: string) => ({ kind: 'link' as const, url, title });
const folder = (id: string, name: string, words: string[] = []): Folder => ({ id, name, face: '⭐', color: '#fff', words, createdAt: 0, updatedAt: 0 });
const item = (folderId: string, url: string, title?: string): Item => ({ ...link(url, title), id: url, folderId, placed: true, createdAt: 0, updatedAt: 0 });

test('sites and subjects find their folder', () => {
  const at = (u: string, t?: string) => folderFor(link(u, t), [], []);
  expect(at('https://www.youtube.com/watch?v=1')).toBe('f-tonton');
  expect(at('https://vt.tiktok.com/abc', 'Resepi ayam masak merah')).toBe('f-masak');
  expect(at('https://my.shopee.com.my/x')).toBe('f-beli');
  expect(at('https://maps.app.goo.gl/x')).toBe('f-jalan');
  expect(at('https://www.instagram.com/p/x')).toBe('f-sosial');
  expect(at('https://contoh.my/abc')).toBe('f-lain');
  expect(folderFor({ kind: 'photo' }, [], [])).toBe('f-gambar');
  expect(folderFor({ kind: 'note', note: 'Doa sebelum tidur' }, [], [])).toBe('f-iman');
  expect(folderFor({ kind: 'note', note: 'Telefon Abu' }, [], [])).toBe('f-nota');
});

test('words given to a folder win, and deleted folders stay away', () => {
  const kereta = folder('k', 'Kereta', ['tayar', 'mudah.my']);
  expect(folderFor(link('https://www.youtube.com/watch?v=2', 'Cara tukar tayar'), [kereta], [])).toBe('k');
  expect(folderFor(link('https://www.mudah.my/iklan'), [kereta], [])).toBe('k');
  expect(folderFor(link('https://youtu.be/1'), [], [], ['f-tonton'])).toBe('f-lain');
});

test('moving things teaches the next ones', () => {
  const k = folder('k', 'Projek');
  expect(folderFor(link('https://kedaikayu.my/b'), [k], [item('k', 'https://kedaikayu.my/a')])).toBe('k');
  // One TikTok moved somewhere does not send every TikTok there.
  expect(folderFor(link('https://www.tiktok.com/@x/video/2', 'Kucing comel'), [k], [item('k', 'https://www.tiktok.com/@x/video/1', 'Meja kayu')])).toBe('f-tonton');
});

test('reads the title and picture of a page', () => {
  const html = `<head><title>Lain</title><meta content="Kek &amp; kuih &#39;raya&#39;" property="og:title"><meta property='og:image' content='/a.jpg'></head>`;
  expect(readHead(html, 'https://contoh.my/x/y')).toEqual({ title: "Kek & kuih 'raya'", image: 'https://contoh.my/a.jpg' });
  expect(readHead('<title> Satu\n  dua </title>', 'https://a.my').title).toBe('Satu dua');
  expect(readHead('', 'https://a.my')).toEqual({ title: undefined, image: undefined });
  expect(oembed('https://youtu.be/x')).toContain('youtube.com/oembed');
  expect(oembed('https://tiktok.com.jahat.my/x')).toBeUndefined();
});
