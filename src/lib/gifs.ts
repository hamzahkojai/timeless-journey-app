import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { t } from './lang';
import { native, newId } from './native';
import { PACKS } from './stickers';
import { useApp } from './store';
import type { Media, Placed, WebGif } from './types';
import { tidy } from './when';

/** Moving stickers: a search on KLIPY, and animated emoji that need no key. */
export type GifKind = 'stickers' | 'gifs' | 'static-memes';
export interface Found { id: string; title: string; /** A small one, for the list. */ small: WebGif; web: WebGif }

/** The key that came with this build, or one that was pasted in the app. */
export const gifKey = () => useApp.getState().settings.gifKey || import.meta.env.VITE_KLIPY_KEY || '';

type Files = Record<string, Record<string, { url?: string; width?: number; height?: number }> | undefined>;
const FORMATS = ['webp', 'gif', 'png', 'jpg'];
function best(file: Files, sizes: string[], kind: GifKind): WebGif | undefined {
  for (const s of sizes) for (const f of FORMATS) {
    const x = file[s]?.[f];
    if (x?.url?.startsWith('https://')) return { url: x.url, w: x.width || 1, h: x.height || 1, flat: kind !== 'stickers' || undefined };
  }
  return undefined;
}

/** What KLIPY answered, in its own order. */
export function readGifs(json: any, kind: GifKind): { list: Found[]; more: boolean } {
  const page = json?.data;
  const list = (Array.isArray(page?.data) ? page.data : []).flatMap((x: any): Found[] => {
    const file: Files | undefined = x?.file;
    const web = file && best(file, ['md', 'hd', 'sm', 'xs'], kind), small = file && best(file, ['sm', 'xs', 'md', 'hd'], kind);
    return web && small ? [{ id: String(x.slug ?? x.id), title: String(x.title ?? ''), small, web }] : [];
  });
  return { list, more: !!page?.has_next };
}

export class GifError extends Error { constructor(message: string, readonly badKey = false) { super(message); } }

/** Looks for `q`, or for what is popular now. */
export async function searchGifs(kind: GifKind, q: string, page: number, key = gifKey()) {
  const ask = new URLSearchParams({ page: String(page), per_page: '24', content_filter: 'medium', ...(q ? { q } : {}) });
  const url = `https://api.klipy.com/api/v1/${encodeURIComponent(key)}/${kind}/${q ? 'search' : 'trending'}?${ask}`;
  let status = 0, json: any;
  try {
    // On the phone the request goes around the browser, which may not read answers of other sites.
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.get({ url, responseType: 'json', connectTimeout: 12_000, readTimeout: 12_000 });
      status = r.status;
      json = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    } else {
      const r = await fetch(url);
      status = r.status;
      json = await r.json();
    }
  } catch {
    if (!status) throw new GifError(t('Carian GIF perlukan internet. Cuba lagi.', 'GIF search needs the internet. Try again.'));
  }
  if (status === 429) throw new GifError(t('Dah terlalu banyak carian. Cuba lagi sekejap lagi.', 'Too many searches for now. Try again in a while.'));
  // KLIPY answers a key it doesn't know with 404.
  if ([401, 403, 404].includes(status)) throw new GifError(t('KLIPY tak terima kunci ni. Semak balik.', 'KLIPY didn\'t accept this key. Please check it.'), true);
  if (status !== 200 || !json?.result) throw new GifError(t('Carian GIF tak dapat dibuat sekarang.', 'GIF search isn\'t available right now.'));
  return readGifs(json, kind);
}

// ---------- Animated emoji ----------

export interface Emoji { code: string; face: string; words: string[] }
export const readEmoji = (text: string): Emoji[] => text.trim().split('\n').map((l) => { const [code, face, ...words] = l.split(' '); return { code, face, words }; });
let emoji: Promise<Emoji[]> | undefined;
export const loadEmoji = () => (emoji ??= import('../assets/moving-emoji.txt?raw').then((m) => readEmoji(m.default)));

const INSIDE = new Set(PACKS.find((p) => p.id === 'gif')!.refs);
/** The emoji's picture inside the app, if it is one of those. */
export const insideRef = (e: Emoji) => (INSIDE.has(`gif/${e.code}`) ? `gif/${e.code}` : undefined);

/** "laughing" also finds what is called "laugh". */
const stem = (w: string) => (w.length > 5 ? w.replace(/(ing|ed|s)$/, '') : w);
/** Emoji that fit every word of `q`, the ones that ship with the app first. */
export function findEmoji(all: Emoji[], q: string, most = 18): Emoji[] {
  const asked = q.toLowerCase().split(/\s+/).filter(Boolean).map(stem);
  if (!asked.length) return [];
  const score = (e: Emoji) => {
    let n = insideRef(e) ? 2 : 0;
    for (const a of asked) {
      if (e.words.includes(a)) n += 3;
      else if (a.length > 2 && e.words.some((w) => w.startsWith(a))) n += 1;
      else return 0;
    }
    return n;
  };
  return all.map((e) => ({ e, n: score(e) })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, most).map((x) => x.e);
}

/** Fetches a moving emoji and keeps it in the journal, so it works without internet from then on. */
export const keepEmoji = async (e: Emoji): Promise<Media> => tidy(await native.keepImage({ url: `https://fonts.gstatic.com/s/e/notoemoji/latest/${e.code}/512.webp`, id: newId() }));

/** Only the original file of these moves. A picture that stands still may be one of them too, which does no harm. */
export const movingFile = (m?: Media) => !!m && m.kind === 'image' && /\.(gif|webp)$/i.test(m.file);
export const moves = (p: Placed) => !!p.web || (p.type === 'pack' && p.ref.startsWith('gif/')) || (p.type === 'photo' && movingFile(p.media));
