import { ask } from '../ui/kit';
import { bringIn, byDay, entriesByDay, nameOf } from './add';
import { amount, t } from './lang';
import { native, newId } from './native';
import { blankEntry, fail, isEmpty, open, saveDraft, saveEntry, toast, useApp, whileBusy } from './store';
import type { Media } from './types';
import { keepLink, keepNote, keepPhotos, linkIn, showFolder } from './vault';
import { tidy } from './when';
import { create } from 'zustand';

/** The gallery is one screen that anything can call. */
export const useGallery = create<{ job?: { done: (uris: string[]) => void } }>(() => ({}));
export const pickFromGallery = () => new Promise<string[]>((done) => useGallery.setState({ job: { done } }));

/** While the camera or a file picker is open the app is in the background, and must not lock. */
export const away = { on: false };
export async function outside<T>(job: () => Promise<T>): Promise<T | undefined> {
  away.on = true;
  try {
    return await job();
  } catch (e) {
    fail(e);
    return undefined;
  } finally {
    setTimeout(() => (away.on = false), 1500);
  }
}

export async function shoot(kind: 'image' | 'video'): Promise<Media | undefined> {
  const r = await outside(() => native.capture({ kind, id: newId() }));
  return r?.media && tidy(r.media);
}

/** Opens a new entry around some media, on the day it was made. */
export async function openWith(media: Media[], bookId?: string, text = '') {
  const lead = media.find((m) => m.at) ?? media[0];
  const e = blankEntry(bookId, lead?.at ?? Date.now());
  e.media = media;
  e.text = text;
  const placed = media.find((m) => m.lat != null);
  if (placed) e.place = await whileBusy(t('Mencari nama tempat', 'Finding the place name'), () => nameOf(placed));
  open({ name: 'editor', entry: e, isNew: true });
}

export async function addMany(uris: string[], bookId?: string, text = '') {
  const media = await bringIn(uris);
  if (!media.length) return;
  const days = byDay(media).length;
  if (days > 1) {
    const how = await ask({
      title: t(`Gambar dari ${days} hari`, `Photos from ${days} days`),
      text: t('Setiap hari boleh jadi entri sendiri, pada tarikh, masa dan lokasi gambar tu.', 'Each day can be its own entry, with the date, time and place of its photos.'),
      options: [{ id: 'split', label: t(`Buat ${days} entri ikut hari`, `Make ${days} entries, one per day`), strong: true }, { id: 'one', label: t('Letak dalam satu entri', 'Put them in one entry') }],
    });
    if (!how) return void native.deleteMedia({ files: media.map((m) => m.file) }).catch(() => {});
    if (how === 'split') {
      const n = await whileBusy(t('Menyusun ikut hari', 'Sorting by day'), () => entriesByDay(media, bookId));
      if (n) toast(t(`${n} entri dah masuk ikut tarikh gambar.`, `${amount(n, '', 'entry', 'entries')} added by photo date.`));
      return;
    }
  }
  await openWith(media, bookId, text);
}

export type Way = 'write' | 'gallery' | 'image' | 'video' | 'voice';
export async function begin(way: Way, bookId?: string, prompt?: string) {
  if (way === 'gallery') {
    const uris = await pickFromGallery();
    if (uris.length) await addMany(uris, bookId);
  } else if (way === 'image' || way === 'video') {
    const m = await shoot(way);
    if (m) await openWith([m], bookId);
  } else {
    const e = blankEntry(bookId);
    e.prompt = prompt;
    open({ name: 'editor', entry: e, isNew: true, start: way === 'voice' ? 'voice' : undefined });
  }
}

/**
 * Opens a page around what was caught from the home screen widget. A page that was still being written is saved first,
 * because it can't wait underneath.
 */
export async function openSnap(): Promise<boolean> {
  const snap = await native.takeSnap();
  if (!snap.media.length && !snap.text && !snap.gallery) return false;
  const writing = useApp.getState().stack.some((s) => s.name === 'editor');
  // The draft follows the writing by half a second.
  if (writing) await new Promise((r) => setTimeout(r, 700));
  const { draft } = useApp.getState();
  if (draft && !isEmpty(draft.entry)) {
    await saveEntry(draft.entry);
    toast(t('Entri yang belum siap tadi dah disimpan.', 'Your unfinished entry has been saved.'));
  }
  useApp.setState((s) => ({ stack: s.stack.filter((x) => x.name !== 'editor') }));
  const e = blankEntry();
  e.media = snap.media.map(tidy);
  e.at = e.media.find((m) => m.at)?.at ?? e.at;
  e.text = snap.text;
  await saveDraft(isEmpty(e) ? undefined : { entry: e, isNew: true });
  await native.clearSnap();
  open({ name: 'editor', entry: e, isNew: true, start: snap.gallery ? 'gallery' : undefined });
  return true;
}

/** Runs what the app was opened for: a shortcut, the reminder, or photos shared from another app. */
export async function runLaunch() {
  const l = await native.takeLaunch();
  if (!l.action) return;
  if (l.action === 'snap') return void (await openSnap());
  const writing = useApp.getState().stack.some((s) => s.name === 'editor');
  const link = l.action === 'share' && !l.uris?.length ? linkIn(l.text) : undefined;
  if (link) {
    const rest = l.text!.replace(link, ' ').replace(/\s+/g, ' ').trim();
    const i = await keepLink(link, l.subject || (rest.length < 160 && rest) || undefined);
    if (!writing) showFolder(i.folderId);
    return;
  }
  if (l.action === 'letter') {
    // One that was deleted meanwhile still leads to the others.
    if (!writing) open(useApp.getState().letters[l.id ?? ''] ? { name: 'letter', id: l.id! } : { name: 'letters' });
    return;
  }
  if (l.action === 'settings') return writing ? undefined : open({ name: 'settings' });
  if (writing) return toast(t('Simpan entri ni dulu, lepas tu cuba lagi.', 'Save this entry first, then try again.'));
  if (l.action === 'share') {
    if (!l.uris?.length && !l.text?.trim()) return;
    const where = await ask({ title: t('Simpan di mana?', 'Save where?'), options: [{ id: 'journal', label: t('Entri jurnal', 'Journal entry'), strong: true }, { id: 'vault', label: t('Folder simpanan', 'Saved folder') }] });
    if (where === 'journal') {
      if (l.uris?.length) await addMany(l.uris, undefined, l.text);
      else await openWith([], undefined, l.text);
    } else if (where) {
      const url = linkIn(l.text);
      // A picture that came with a link is the link's own.
      if (url && l.uris?.length === 1) {
        const [pic] = await bringIn(l.uris);
        const rest = l.text!.replace(url, ' ').replace(/\s+/g, ' ').trim();
        const i = await keepLink(url, l.subject || (rest.length < 160 && rest) || undefined, undefined, pic?.kind === 'image' ? pic : undefined);
        return showFolder(i.folderId);
      }
      if (l.uris?.length) await keepPhotos(await bringIn(l.uris));
      else await keepNote(l.text!.trim());
      open({ name: 'vault' });
    }
  } else if (l.action === 'entry') {
    const e = useApp.getState().entries[l.id ?? ''];
    if (e && !e.deletedAt) open({ name: 'entry', id: e.id, list: [e.id] });
  } else await begin(l.action === 'photo' ? 'image' : l.action, undefined, l.prompt);
}
