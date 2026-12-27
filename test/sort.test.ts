import { expect, test } from 'vitest';
import { direct, folderFor, isDoor, isDull, oembed, readHead, trimTitle } from '../src/lib/sort';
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
  expect(readHead(html, 'https://contoh.my/x/y')).toEqual({ title: "Kek & kuih 'raya'", images: ['https://contoh.my/a.jpg'] });
  expect(readHead('<title> Satu\n  dua </title>', 'https://a.my').title).toBe('Satu dua');
  expect(readHead('', 'https://a.my')).toEqual({ title: undefined, images: [] });
  expect(oembed('https://youtu.be/x')).toContain('youtube.com/oembed');
  expect(oembed('https://tiktok.com.jahat.my/x')).toBeUndefined();
});

test('finds the picture where shops and classifieds put it', () => {
  const ld = '<script type="application/ld+json">{"@graph":[{"@type":"Car","image":[{"url":"/kereta.jpg"},"https://b.my/2.jpg"]}]}</script>';
  expect(readHead(`<title>Kereta</title>${ld}`, 'https://a.my/x').images).toEqual(['https://a.my/kereta.jpg', 'https://b.my/2.jpg']);
  expect(readHead('<meta name="twitter:image:src" content="//c.my/a.jpg?x=1&amp;y=2">', 'https://a.my').images).toEqual(['https://c.my/a.jpg?x=1&y=2']);
  expect(readHead('<meta property=og:image content=https://c.my/b.jpg>', 'https://a.my').images).toEqual(['https://c.my/b.jpg']);
  expect(readHead('<meta property="og:title" content="a > b"><link rel="image_src" href="/l.png">', 'https://a.my')).toEqual({ title: 'a > b', images: ['https://a.my/l.png'] });
  // Half a page, or a picture that is written into the page itself, is no picture.
  expect(readHead('<script type="application/ld+json">{"image":</script><meta property="og:image" content="data:image/png;base64,xx">', 'https://a.my').images).toEqual([]);
});

test('a guard at the door is not the page', () => {
  expect(['Just a moment...', 'Attention Required! | Cloudflare', 'Access Denied', '403 Forbidden', 'Login'].every((t) => isDoor(t))).toBe(true);
  expect(isDoor('Shopee Malaysia | Free Shipping Across Malaysia')).toBe(true);
  expect(isDoor('', 'https://shopee.com.my/verify/traffic/error?home_url=x')).toBe(true);
  expect(isDoor('Login form stencil', 'https://shopee.com.my/Login-form-stencil-i.1.2')).toBe(false);
  expect(isDoor('2020 Contoh Sedan 1.5 Auto')).toBe(false);
});

test('a Shopee share leads to the product, without the logo and the sales talk', () => {
  expect(direct('https://shopee.com.my/opaanlp/11111/22222?exp_group=rollout')).toBe('https://shopee.com.my/product/11111/22222');
  expect(direct('https://shopee.com.my/product/1/2')).toBe('https://shopee.com.my/product/1/2');
  expect(direct('https://contoh.my/opaanlp/1/2')).toBe('https://contoh.my/opaanlp/1/2');
  expect(isDull('https://deo.shopeemobile.com/shopee/share.png', 'https://shopee.com.my/product/1/2')).toBe(true);
  expect(isDull('https://down-my.img.susercontent.com/file/my-1', 'https://shopee.com.my/product/1/2')).toBe(false);
  expect(isDull('https://mcdn.mudah.my/images/mudah_fb_logo.jpg', 'https://www.mudah.my/')).toBe(true);
  expect(trimTitle('Check out Lampu Meja for RM49.00. Get it on Shopee now! .')).toBe('Lampu Meja, RM49.00');
  expect(trimTitle('Check out this cake')).toBe('Check out this cake');
  expect(trimTitle(undefined)).toBeUndefined();
});
