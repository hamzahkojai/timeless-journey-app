import { loadPhoto } from './card';
import { t } from './lang';
import { src } from './native';
import { PACKS, packUrl } from './stickers';
import type { Deco, Media } from './types';

/** The stickers that the book puts in the empty places of its pages by itself. */
export interface Theme { id: string; name: string; refs: string[] }
const of = (...ids: string[]) => ids.flatMap((id) => PACKS.find((p) => p.id === id)?.refs ?? []);
export const THEMES: Theme[] = [
  { id: 'bunga', name: t('Bunga', 'Flowers'), refs: of('cut-bunga') },
  { id: 'kupu', name: t('Rama-rama', 'Butterflies'), refs: of('cut-kupu') },
  { id: 'burung', name: t('Burung', 'Birds'), refs: of('cut-burung') },
  { id: 'kertas', name: t('Setem & tiket', 'Stamps & tickets'), refs: of('cut-kertas') },
  { id: 'antik', name: t('Barang lama', 'Old treasures'), refs: of('cut-antik') },
  { id: 'gaya', name: t('Gaya dulu-dulu', 'Vintage ladies'), refs: of('cut-gaya') },
  { id: 'haiwan', name: t('Haiwan', 'Animals'), refs: of('cut-haiwan') },
  { id: 'laut', name: t('Laut', 'Sea'), refs: of('cut-laut') },
  { id: 'comel', name: t('Comel 3D', 'Cute 3D'), refs: of('alam', 'makan', 'benda') },
  { id: 'lukisan', name: t('Lukisan', 'Paintings'), refs: of('met-lukisan') },
  { id: 'kad', name: t('Kad bunga', 'Flower cards'), refs: of('met-bunga').filter((r) => r > 'met/4005' && r < 'met/4006') },
];
/** The writer's own pictures, which are in the settings. */
export const MINE = 'mine';
export const USUAL = ['bunga', 'kupu', 'burung', 'kertas', 'antik'];
/** How many stickers a page gets, for each choice of `much`. */
const COUNT = { left: [0, 1, 3, 6], right: [0, 2, 4, 8] };
export const muchOf = (d?: Deco) => d?.much ?? 2;
export const themesOf = (d?: Deco) => d?.themes ?? USUAL;

export const mineRef = (m: Media) => `${MINE}/${m.id}`;

/** Which stickers a page gets. Each comes from another theme than the one before it, and none comes twice. */
export function choose(d: Deco | undefined, mine: Media[], side: 'left' | 'right', r: () => number): string[] {
  const lists = themesOf(d).map((id) => (id === MINE ? mine.map(mineRef) : THEMES.find((x) => x.id === id)?.refs ?? [])).filter((x) => x.length).map((x) => [...x]);
  const out: string[] = [];
  const n = COUNT[side][muchOf(d)];
  let last: string[] | undefined;
  while (out.length < n && lists.some((x) => x.length)) {
    const full = lists.filter((x) => x.length);
    const others = full.filter((x) => x !== last);
    const from = (others.length ? others : full);
    last = from[Math.floor(r() * from.length)];
    out.push(...last.splice(Math.floor(r() * last.length), 1));
  }
  return out;
}

// ---------- Room on the page ----------

export interface Box { x: number; y: number; w: number; h: number }
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
export interface Page { /** Where stickers may go. */ room: Box; /** Words, which stay free. */ words: Box[]; /** Photos, which a sticker may only touch at the edge. */ photos: Box[]; /** Stickers that are there already. */ stuck: Box[] }

/** Finds a place for something that is `shape` times as wide as it is high, as large as fits. */
export function place(p: Page, shape: number, most: number, least: number, r: () => number): Box | undefined {
  for (let size = most; size >= least; size *= 0.86) {
    // The same area for wide and tall ones.
    const w = Math.min(size * Math.sqrt(shape), p.room.w), h = w / shape;
    if (h > p.room.h) continue;
    let best: Box | undefined, top = -Infinity;
    for (let i = 0; i < 90; i++) {
      const b = { x: p.room.x + r() * (p.room.w - w), y: p.room.y + r() * (p.room.h - h), w, h };
      const area = w * h;
      if (p.words.some((o) => shared(b, o) > area * 0.015)) continue;
      const over = p.photos.reduce((n, o) => n + shared(b, o), 0);
      if (over > area * 0.2 || p.stuck.some((o) => shared(b, o) > Math.min(area, o.w * o.h) * 0.08)) continue;
      const near = Math.min(700, ...p.stuck.map((o) => Math.hypot(o.x + o.w / 2 - b.x - w / 2, o.y + o.h / 2 - b.y - h / 2)));
      const score = near + r() * 160 - (over / area) * 500;
      if (score > top) { top = score; best = b; }
    }
    if (best) return best;
  }
  return undefined;
}

// ---------- The writer's own pictures ----------

/** Pixels that belong to the plain background around a picture, or nothing when there is no such background. */
export function backdrop(px: Uint8ClampedArray, w: number, h: number): Uint8Array | undefined {
  const rim: number[] = [];
  for (let x = 0; x < w; x++) rim.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) rim.push(y * w, y * w + w - 1);
  // The usual colour of the rim.
  const mid = [0, 1, 2].map((k) => rim.map((i) => px[i * 4 + k]).sort((a, b) => a - b)[rim.length >> 1]);
  const far = (i: number) => Math.max(...mid.map((m, k) => Math.abs(px[i * 4 + k] - m)));
  if (rim.filter((i) => far(i) < 20).length < rim.length * 0.82) return undefined;
  const out = new Uint8Array(w * h);
  const todo = rim.filter((i) => far(i) < 26);
  todo.forEach((i) => { out[i] = 1; });
  let count = todo.length;
  while (todo.length) {
    const i = todo.pop()!, x = i % w;
    for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !out[j] && far(j) < 26) { out[j] = 1; count++; todo.push(j); }
  }
  // Nearly everything or nearly nothing went: that was not a background.
  if (count > w * h * 0.97 || count < w * h * 0.08) return undefined;
  // Shadows and marks near the rim are small pieces beside the thing itself.
  const seen = Uint8Array.from(out), parts: number[][] = [];
  for (let i = 0; i < seen.length; i++) {
    if (seen[i]) continue;
    seen[i] = 1;
    const part = [i];
    for (let n = 0; n < part.length; n++) {
      const j = part[n], x = j % w;
      for (const q of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (q >= 0 && q < seen.length && !seen[q]) { seen[q] = 1; part.push(q); }
    }
    parts.push(part);
  }
  const most = Math.max(...parts.map((x) => x.length));
  const by = w * 0.05, onRim = (i: number) => { const x = i % w; return x < by || x >= w - by || i < w * h * 0.05 || i >= w * h * 0.95; };
  for (const part of parts) if (part.length < most * (part.some(onRim) ? 0.4 : 0.06)) for (const i of part) out[i] = 1;
  return out;
}

/** The part of a picture that can be seen. */
function seenBox(px: Uint8ClampedArray, w: number, h: number) {
  let l = w, u = h, r = 0, d = 0;
  for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] > 40) { const x = i % w, y = (i - x) / w; l = Math.min(l, x); r = Math.max(r, x + 1); u = Math.min(u, y); d = Math.max(d, y + 1); }
  return r > l ? { x: l, y: u, w: r - l, h: d - u } : { x: 0, y: 0, w, h };
}

/** Cuts a picture out of its plain background and gives it a white edge. A photo without one becomes a small print. */
function cutOut(img: HTMLImageElement): HTMLCanvasElement {
  const k = Math.min(1, 380 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k)), edge = 9;
  const make = (a: number, b: number) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; };
  const body = make(w, h), b = body.getContext('2d', { willReadFrequently: true })!;
  b.imageSmoothingQuality = 'high';
  b.drawImage(img, 0, 0, w, h);
  const data = b.getImageData(0, 0, w, h), px = data.data;
  let clear = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 40) clear++;
  let cut = clear > w * h * 0.03;
  if (!cut) {
    const out = backdrop(px, w, h);
    if (out) {
      cut = true;
      for (let i = 0; i < out.length; i++) {
        if (out[i]) px[i * 4 + 3] = 0;
        else if (out[i - 1] || out[i + 1] || out[i - w] || out[i + w]) px[i * 4 + 3] = 150;
      }
      b.putImageData(data, 0, 0);
    }
  }
  const o = cut ? seenBox(px, w, h) : { x: 0, y: 0, w, h };
  const all = make(o.w + edge * 2, o.h + edge * 2), c = all.getContext('2d')!;
  if (!cut) {
    c.fillStyle = '#fffdf6';
    c.fillRect(0, 0, all.width, all.height);
  } else {
    for (let i = 0; i < 28; i++) c.drawImage(body, edge - o.x + Math.cos((i / 14) * Math.PI) * (edge - 2), edge - o.y + Math.sin((i / 14) * Math.PI) * (edge - 2));
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#fffdf6';
    c.fillRect(0, 0, all.width, all.height);
    c.globalCompositeOperation = 'source-over';
  }
  c.drawImage(body, edge - o.x, edge - o.y);
  return all;
}

const kept = new Map<string, Promise<HTMLCanvasElement | undefined>>();
export function mineArt(m: Media) {
  let p = kept.get(m.id);
  if (!p) {
    p = (async () => { const img = (await loadPhoto(src.full(m))) ?? (await loadPhoto(src.thumb(m))); return img && cutOut(img); })();
    kept.set(m.id, p);
    // One that could not be read gets another chance.
    void p.then((x) => { if (!x) kept.delete(m.id); }, () => kept.delete(m.id));
  }
  return p;
}

export async function loadDeco(ref: string, mine: Media[]): Promise<HTMLImageElement | HTMLCanvasElement | undefined> {
  if (!ref.startsWith(MINE + '/')) return loadPhoto(packUrl(ref));
  const m = mine.find((x) => mineRef(x) === ref);
  return m && mineArt(m);
}
