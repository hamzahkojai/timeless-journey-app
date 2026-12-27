import { dayKey } from './dates';
import { amount, t } from './lang';
import { message, native, newId } from './native';
import { exact } from './places';
import { blankEntry, saveEntry, toast, useApp } from './store';
import type { Media, Place } from './types';
import { tidy } from './when';

/** Copies picked items in, one at a time, and says which could not be read. */
export async function bringIn(uris: string[]): Promise<Media[]> {
  const out: Media[] = [];
  const bad: string[] = [];
  try {
    for (const [i, uri] of uris.entries()) {
      useApp.setState({ busy: { text: uris.length > 1 ? t(`Memasukkan ${i + 1} daripada ${uris.length}`, `Adding ${i + 1} of ${uris.length}`) : t('Memasukkan fail', 'Adding files') } });
      try {
        out.push(tidy(await native.importMedia({ uri, id: newId() })));
      } catch (e) {
        bad.push(message(e));
      }
    }
  } finally {
    useApp.setState({ busy: undefined });
  }
  if (bad.length) toast(bad.length === 1 ? bad[0] : t(`${bad.length} fail tak dapat dimasukkan. ${bad[0]}`, `${amount(bad.length, '', 'file')} couldn't be added. ${bad[0]}`));
  return out;
}

export async function nameOf(m: { lat?: number; lon?: number }): Promise<Place | undefined> {
  if (m.lat == null || m.lon == null) return undefined;
  const at = { lat: m.lat, lon: m.lon };
  try {
    return await exact({ ...at, ...(await native.placeName(at)) });
  } catch {
    return exact(at);
  }
}

export function byDay(media: Media[]): Media[][] {
  const days = new Map<string, Media[]>();
  for (const m of [...media].sort((a, b) => (a.at ?? 0) - (b.at ?? 0))) {
    const k = m.at ? dayKey(m.at) : '';
    days.set(k, [...(days.get(k) ?? []), m]);
  }
  return [...days.values()];
}

/** One entry for each day, filed at the time of its first photo. */
export async function entriesByDay(media: Media[], bookId?: string) {
  const groups = byDay(media);
  for (const g of groups) {
    const e = blankEntry(bookId, g[0].at ?? Date.now());
    e.media = g;
    e.place = await nameOf(g.find((m) => m.lat != null) ?? {});
    await saveEntry(e);
  }
  return groups.length;
}
