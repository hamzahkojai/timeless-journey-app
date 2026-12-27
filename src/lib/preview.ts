import { create } from 'zustand';
import { native, newId } from './native';
import { direct, isDoor, isDull, oembed, readHead } from './sort';
import type { Media, Tried } from './types';
import { tidy } from './when';

/** The links whose page is being read right now, so their cards can say so. */
export const useLooking = create<{ urls: string[] }>(() => ({ urls: [] }));

/** A page without a picture is asked again after a while, but not forever. */
export const mayTry = (x: { url?: string; tried?: Tried }, now = Date.now()) =>
  navigator.onLine !== false && !useLooking.getState().urls.includes(x.url ?? '') && (!x.tried || (x.tried.n < 4 && now - x.tried.at > x.tried.n * 6 * 36e5));
export const again = (t?: Tried): Tried => ({ n: (t?.n ?? 0) + 1, at: Date.now() });

export interface Preview {
  title?: string;
  media?: Media;
  /** Where the link leads in the end. */
  url: string;
}

/** Small ones are logos and counters, not a picture of the page. */
const tiny = (m: Media) => !!m.w && !!m.h && (m.w < 120 || m.h < 90);

async function read(url: string, picture: boolean): Promise<Preview> {
  let at = url;
  let title: string | undefined;
  let media: Media | undefined;
  const seen = new Set<string>();
  const keep = async (images: (string | undefined)[]) => {
    for (const image of images.filter((i): i is string => !!i && !seen.has(i) && !isDull(i, at)).slice(0, 3)) {
      if (media || !picture) return;
      seen.add(image);
      const m = await native.keepImage({ url: image, id: newId(), from: at }).then(tidy).catch(() => undefined);
      if (m && tiny(m)) await native.deleteMedia({ files: [m.file] }).catch(() => {});
      else media = m;
    }
  };
  const name = (t?: string) => { if (!title && !isDoor(t)) title = t || undefined; };
  const short = async (u: string) => {
    const api = oembed(u);
    if (!api) return;
    const r = JSON.parse((await native.readPage({ url: api })).text);
    name(r.title);
    await keep([r.thumbnail_url]);
  };
  const done = () => title && (media || !picture);

  await short(url).catch(() => {});
  if (!done()) {
    try {
      const page = await native.readPage({ url });
      const moved = page.url !== url;
      at = direct(page.url);
      if (moved) await short(at).catch(() => {});
      const head = readHead(page.text, at);
      if (!isDoor(head.title, at)) name(head.title);
      if (!isDoor(head.title, at)) await keep(head.images);
    } catch { /* The next way in may still work. */ }
  }
  // Many shops and classifieds answer only a real browser, or fill in their page with scripts.
  if (!done()) {
    try {
      const page = await native.lookPage({ url: at });
      const head = readHead(page.text, page.url);
      if (!isDoor(head.title, page.url)) {
        at = page.url;
        name(head.title);
        await keep([...head.images.slice(0, 2), page.image]);
      }
    } catch { /* No picture this time. */ }
  }
  return { title, media, url: at };
}

let line: Promise<unknown> = Promise.resolve();
/** The title and picture of a link. One at a time, because there is one hidden browser. */
export function preview(url: string, picture = true): Promise<Preview> {
  useLooking.setState((s) => ({ urls: [...s.urls, url] }));
  const job = line.then(() => read(url, picture)).finally(() => useLooking.setState((s) => {
    const k = s.urls.indexOf(url);
    return { urls: s.urls.filter((_, n) => n !== k) };
  }));
  line = job.catch(() => {});
  return job;
}
