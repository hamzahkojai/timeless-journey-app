import { create } from 'zustand';
import { ask } from '../ui/kit';
import { nameOf } from './add';
import { dayKey } from './dates';
import { amount, t } from './lang';
import { native, newId, pathUrl, src, type OldPhoto } from './native';
import { late } from './thumbs';
import { outside } from './start';
import { blankEntry, open, ownVisuals, saveEntry, saveSettings, toast, useApp, whileBusy } from './store';
import type { Entry, Media } from './types';
import { tidy } from './when';

/** One photo or video from this day in another year, wherever it was found. */
export interface Old extends OldPhoto {
  from: 'phone' | 'google' | 'journal';
  /** The entry that already has it. */
  entryId?: string;
  /** Only for one that is in the journal and nowhere else. */
  media?: Media;
}
export interface Year {
  ago: number;
  items: Old[];
}

/** When nothing was taken on the day itself, the days around it will do. */
export const NEAR = 3;
/** More than this in one year would no longer be watched to the end. */
const MOST = 20;

const day = (y: number, m: number, d: number) => Date.UTC(y, m, d) / 864e5;
/** Which time round a moment belongs to: how many years ago, and how many days before or after today's date. */
export function round(at: number, now: number) {
  const a = new Date(at);
  const n = new Date(now);
  let best = { ago: 0, off: Infinity };
  for (const y of [a.getFullYear() - 1, a.getFullYear(), a.getFullYear() + 1]) {
    const last = new Date(y, n.getMonth() + 1, 0).getDate();
    const off = day(a.getFullYear(), a.getMonth(), a.getDate()) - day(y, n.getMonth(), Math.min(n.getDate(), last));
    if (Math.abs(off) < Math.abs(best.off)) best = { ago: n.getFullYear() - y, off };
  }
  return best;
}

/** At most `most`, spread evenly from the first to the last. */
export const spread = <T,>(all: T[], most = MOST) => (all.length <= most ? all : Array.from({ length: most }, (_, i) => all[Math.round((i * (all.length - 1)) / (most - 1))]));

/** The same moment, whether a file keeps parts of a second or not. */
const second = (at: number) => Math.floor(at / 1000);

/** Everything from this day in other years, each photo once, the latest year first. */
export function gather(phone: OldPhoto[], google: OldPhoto[], entries: Entry[], hidden: string[], now: number): { years: Year[]; near: boolean } {
  const near = (at?: number) => at != null && Math.abs(round(at, now).off) <= NEAR && round(at, now).ago > 0;
  const mine = entries.flatMap((e) => ownVisuals(e).map((m) => ({ e, m, at: m.at ?? e.at }))).filter((x) => near(x.at));
  const written = new Map(mine.map((x) => [second(x.at), x.e.id]));
  const seen = new Set<number>();
  const all: Old[] = [];
  const put = (from: Old['from'], list: Old[]) => {
    // Photos of one burst share a second, so only another place counts as a repeat.
    const fresh = list.filter((o) => near(o.at) && !seen.has(second(o.at)));
    for (const o of fresh) seen.add(second(o.at));
    all.push(...fresh.map((o) => ({ ...o, from, entryId: o.entryId ?? written.get(second(o.at)) })));
  };
  put('phone', phone as Old[]);
  put('google', google as Old[]);
  put('journal', mine.map(({ e, m, at }) => ({ id: `j-${m.id}`, from: 'journal', kind: m.kind as Old['kind'], at, duration: m.duration, media: m, entryId: e.id })));
  const off = new Set(hidden);
  const left = all.filter((o) => !off.has(o.id));
  const exact = left.filter((o) => round(o.at, now).off === 0);
  const years = new Map<number, Old[]>();
  for (const o of (exact.length ? exact : left).sort((a, b) => a.at - b.at)) {
    const { ago } = round(o.at, now);
    years.set(ago, [...(years.get(ago) ?? []), o]);
  }
  return { years: [...years].sort((a, b) => a[0] - b[0]).map(([ago, items]) => ({ ago, items: spread(items) })), near: !exact.length && left.length > 0 };
}

export const yearsAgo = (n: number) => amount(n, 'tahun lepas', 'year ago', 'years ago');

// ---------- What the phone answered ----------

interface Found {
  /** The day it was looked up for. Empty until the first answer. */
  day: string;
  access: 'all' | 'some' | 'none';
  phone: OldPhoto[];
  google: OldPhoto[];
  /** Bytes used by the small copies from Google Photos. */
  size: number;
}
export const useOld = create<Found>(() => ({ day: '', access: 'none', phone: [], google: [], size: 0 }));

export async function lookBack() {
  const day = dayKey(Date.now());
  useOld.setState({ ...(await native.oldPhotos({ near: NEAR })), day });
}
export async function allowPhotos() {
  await outside(() => native.openGallery({}));
  await lookBack();
}

// ---------- Pictures ----------

const drawn = new Map<string, string>();
/** Where the picture of `o` is, about `max` pixels at its longest. */
export async function pictureOf(o: Old, max: 540 | 1440): Promise<string> {
  if (o.media) return max === 540 || o.kind === 'video' ? src.thumb(o.media) : src.full(o.media);
  if (o.file) return src.old(o.file);
  const key = `${o.uri} ${max}`;
  const had = drawn.get(key);
  if (had) return had;
  const url = pathUrl((await late(native.oldPicture({ uri: o.uri!, max }), 20_000)).path);
  drawn.set(key, url);
  return url;
}
export const forgetPictures = () => drawn.clear();

// ---------- What can be done with one ----------

export async function addFromGoogle() {
  const r = await outside(() => whileBusy(t('Mengambil gambar kecil', 'Getting small copies'), () => native.pickOldPhotos()));
  if (!r?.picked) return;
  await lookBack();
  const failed = r.picked - r.added - r.same - r.undated;
  const bits = [
    r.added && t(`${r.added} gambar masuk`, `${amount(r.added, '', 'photo')} added`),
    r.same && t(`${r.same} memang dah ada`, `${r.same} already here`),
    r.undated && t(`${r.undated} tak ada tarikh`, `${r.undated} without a date`),
    failed && t(`${failed} tak dapat diambil`, `${failed} couldn't be fetched`),
  ].filter(Boolean);
  toast(bits.join(', ') + '.');
}

/** Brings the photos themselves in, dated as they were found. One that Google Photos no longer hands over can come as its small copy. */
async function bring(list: Old[]): Promise<Media[]> {
  const out: Media[] = [];
  const small: Old[] = [];
  const one = async (o: Old, uri: string) => out.push({ ...tidy(await late(native.importMedia({ uri, id: newId() }), 120_000)), at: o.at });
  await whileBusy(t('Memasukkan gambar', 'Adding photos'), async () => {
    let bad: unknown;
    for (const o of list) {
      try {
        await one(o, o.uri!);
      } catch (e) {
        if (o.from === 'google') small.push(o);
        else bad = e;
      }
    }
    if (bad) throw bad;
  });
  if (small.length && (await askSmall())) await whileBusy(t('Memasukkan gambar', 'Adding photos'), async () => { for (const o of small) await one(o, src.oldPath(o.file!)); });
  return out.sort((a, b) => a.at! - b.at!);
}
const askSmall = async () => (await ask({
  title: t('Gambar asal tak dapat diambil', 'Couldn\'t get the original photo'),
  text: t('Mungkin tak ada internet, atau Google Photos dah tak benarkan. Gambar kecil yang ada dalam app boleh dipakai.', 'There may be no internet, or Google Photos no longer allows it. The small copy in the app can be used instead.'),
  options: [{ id: 'small', label: t('Guna gambar kecil', 'Use the small copy'), strong: true }],
})) === 'small';

async function entryOf(list: Old[]) {
  const media = await bring(list);
  if (!media.length) return undefined;
  const e = blankEntry(undefined, media[0].at);
  e.media = media;
  e.place = await nameOf(media.find((m) => m.lat != null) ?? {});
  return e;
}

/** Puts photos in the journal, on the day they were taken. */
export async function keep(list: Old[]) {
  const e = await entryOf(list);
  if (!e) return false;
  await saveEntry(e);
  toast(t('Dah masuk jurnal, pada tarikh gambar tu.', 'Saved in your journal, on the day of the photo.'), { label: t('Buka', 'Open'), run: () => open({ name: 'entry', id: e.id, list: [e.id] }) });
  return true;
}
/** The page to write on, with the photo in it already. */
export const pageFor = (o: Old) => entryOf([o]);

/** Saves a photo from Google Photos in the phone's own gallery. */
export async function download(o: Old) {
  const done = () => toast(t('Dah simpan dalam galeri phone.', 'Saved to your phone\'s gallery.'));
  const got = await (async () => {
    useApp.setState({ busy: { text: t('Mengambil gambar asal', 'Getting the original photo') } });
    try {
      await late(native.saveOldPhoto({ uri: o.uri! }), 120_000);
      return true;
    } catch {
      return false;
    } finally {
      useApp.setState({ busy: undefined });
    }
  })();
  if (got) return done();
  if (await askSmall()) {
    await native.saveOldPhoto({ file: o.file! });
    done();
  }
}

export async function hide(o: Old) {
  const off = () => useApp.getState().settings.oldOff ?? [];
  await saveSettings({ oldOff: [...off(), o.id] });
  toast(t('Gambar ni tak akan keluar lagi.', 'This photo won\'t come up again.'), { label: t('Batal', 'Undo'), run: () => void saveSettings({ oldOff: off().filter((x) => x !== o.id) }) });
}
export async function letGo(ids: string[]) {
  await native.dropOldPhotos({ ids });
  await lookBack();
}
