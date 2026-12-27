import { create } from 'zustand';
import { dayKey } from './dates';
import { firstName } from './firsts';
import { amount, t } from './lang';
import { ALL_PROMPTS, answered, unanswered } from './prompts';
import { promptsFrom, timesOf } from './remind';
import { message, native, newId, setBase } from './native';
import type { Year } from './throwback';
import type { Book, Cover, Draft, Entry, Folder, Item, Letter, Media, Settings } from './types';

export type Tab = 'shelf' | 'calendar' | 'media' | 'map';
export type Screen =
  | { name: 'book'; bookId: string }
  | { name: 'entry'; id: string; list: string[] }
  | { name: 'editor'; entry: Entry; isNew: boolean; start?: 'image' | 'video' | 'voice' | 'gallery' }
  | { name: 'cover'; bookId: string }
  | { name: 'card'; id: string }
  | { name: 'recap'; month: string }
  | { name: 'letters' }
  | { name: 'letter'; id: string }
  | { name: 'write'; id?: string }
  | { name: 'print'; bookId?: string }
  | { name: 'prompts'; pack?: string }
  | { name: 'look' }
  | { name: 'firsts' }
  | { name: 'songs' }
  | { name: 'vault'; add?: boolean }
  | { name: 'folder'; id: string }
  | { name: 'settings' }
  | { name: 'trash' }
  | { name: 'throwback' }
  | { name: 'then'; years: Year[]; year: number }
  | { name: 'story'; ids: string[]; title: string };

interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

interface State {
  ready: boolean;
  entries: Record<string, Entry>;
  books: Record<string, Book>;
  folders: Record<string, Folder>;
  items: Record<string, Item>;
  letters: Record<string, Letter>;
  settings: Settings;
  draft?: Draft;
  tab: Tab;
  stack: (Screen & { key: string })[];
  toast?: Toast;
  busy?: { text: string; done?: number; total?: number };
}

const defaults: Settings = {
  name: '', theme: 'dark', font: 'sans', autoPlace: false, reminder: { on: false, hour: 21, minute: 0 }, myPrompts: [], myStickers: [],
};
/** The two books that everyone starts with, in Malay and in English. */
export const BOOKS: [ms: string, en: string][] = [['Kenangan', 'Memories'], ['Harian', 'Everyday']];
const cover = (color: string, pattern: string): Cover => ({ color, pattern, items: [] });

export const useApp = create<State>(() => ({ ready: false, entries: {}, books: {}, folders: {}, items: {}, letters: {}, settings: defaults, tab: 'shelf', stack: [] }));
const { setState: set, getState: get } = useApp;

// ---------- Messages ----------

let toastTimer = 0;
export function toast(text: string, action?: Toast['action']) {
  clearTimeout(toastTimer);
  set({ toast: { id: Date.now(), text, action } });
  toastTimer = window.setTimeout(() => set({ toast: undefined }), action ? 7000 : 3500);
}
export const hideToast = () => set({ toast: undefined });
export const fail = (e: unknown) => toast(message(e));

export async function whileBusy<T>(text: string, job: () => Promise<T>): Promise<T | undefined> {
  set({ busy: { text } });
  try {
    return await job();
  } catch (e) {
    fail(e);
    return undefined;
  } finally {
    set({ busy: undefined });
  }
}

// ---------- Moving around ----------

/** Sheets and dialogs that the back button closes first. */
const layers: { close: () => void; depth: number }[] = [];
export function addLayer(close: () => void) {
  const layer = { close, depth: get().stack.length };
  layers.push(layer);
  return () => {
    const i = layers.indexOf(layer);
    if (i >= 0) layers.splice(i, 1);
  };
}
export const open = (s: Screen) => set((st) => ({ stack: [...st.stack, { ...s, key: newId() }] }));
export const close = () => set((st) => ({ stack: st.stack.slice(0, -1) }));
export const replace = (s: Screen) => set((st) => ({ stack: [...st.stack.slice(0, -1), { ...s, key: newId() }] }));
/** Returns false when there is nowhere left to go back to. */
export function back() {
  const st = get();
  if (st.busy) return true;
  // A layer of a screen underneath, or of one that is leaving, has to wait.
  const top = layers.findLast((l) => l.depth === st.stack.length);
  if (top) top.close();
  else if (st.stack.length) close();
  else if (st.tab !== 'shelf') set({ tab: 'shelf' });
  else return false;
  return true;
}

// ---------- Reading and saving ----------

const parse = <T,>(all: string[]) =>
  all.flatMap((s) => {
    try {
      return [JSON.parse(s) as T];
    } catch {
      return [];
    }
  });
const byId = <T extends { id: string }>(all: T[]) => Object.fromEntries(all.map((x) => [x.id, x]));

export async function load() {
  const r = await native.loadAll();
  setBase(r.base);
  const settings = { ...defaults, ...parse<Settings>(r.settings ? [r.settings] : [])[0] };
  const books = byId(parse<Book>(r.books));
  if (!Object.keys(books).length) {
    const now = Date.now();
    for (const [i, [name, color, pattern]] of [[t(...BOOKS[0]), '#b9583f', 'compass'], [t(...BOOKS[1]), '#2c5c93', 'waves']].entries()) {
      const b: Book = { id: newId(), name, cover: cover(color, pattern), createdAt: now + i, updatedAt: now };
      books[b.id] = b;
      await native.saveDoc({ type: 'book', id: b.id, json: JSON.stringify(b) });
    }
  }
  const draft = parse<Draft>(r.draft ? [r.draft] : [])[0];
  set({ ready: true, entries: byId(parse<Entry>(r.entries)), books, folders: byId(parse<Folder>(r.folders ?? [])), items: byId(parse<Item>(r.items ?? [])), letters: byId(parse<Letter>(r.letters ?? [])), settings, draft });
  void emptyOldTrash();
}

export async function saveEntry(e: Entry) {
  const old = get().entries[e.id];
  const next = { ...e, updatedAt: Date.now() };
  await native.saveDoc({ type: 'entry', id: e.id, json: JSON.stringify(next) });
  set((s) => ({ entries: { ...s.entries, [e.id]: next } }));
  if (next.prompt) {
    nextQuestion();
    // The phone keeps its own list, which still has the question just answered.
    if (!old && get().settings.reminder.on) void applyReminder(get().settings.reminder).catch(() => {});
  }
  if (old) {
    const kept = new Set(filesOf(next));
    await dropFiles(filesOf(old).filter((f) => !kept.has(f)));
  }
}

export const filesOf = (e: Entry): string[] => [
  ...e.media.map((m) => m.file),
  ...e.songs.flatMap((s) => (s.media ? [s.media.file] : [])),
  ...e.stickers.flatMap((s) => (s.media ? [s.media.file] : [])),
  ...e.links.flatMap((l) => (l.media ? [l.media.file] : [])),
];
const coverFiles = (c: Cover) => [...(c.photo ? [c.photo.file] : []), ...c.items.flatMap((i) => (i.media ? [i.media.file] : []))];

/** Deletes files that no entry, cover, sticker or draft uses any more. */
export async function dropFiles(files: string[]) {
  if (!files.length) return;
  const s = get();
  const used = new Set([
    ...Object.values(s.entries).flatMap(filesOf),
    ...Object.values(s.books).flatMap((b) => coverFiles(b.cover)),
    ...Object.values(s.items).flatMap((i) => (i.media ? [i.media.file] : [])),
    ...Object.values(s.letters).flatMap((l) => l.media.map((m) => m.file)),
    ...s.settings.myStickers.map((m) => m.file),
    ...(s.settings.wall ? [s.settings.wall.photo.file] : []),
    ...(s.draft ? filesOf(s.draft.entry) : []),
  ]);
  const gone = files.filter((f) => !used.has(f));
  if (gone.length) await native.deleteMedia({ files: gone });
}

export async function trashEntry(id: string) {
  const e = get().entries[id];
  await saveEntry({ ...e, deletedAt: Date.now() });
  toast(t('Entri dibuang', 'Entry moved to the trash'), { label: t('Batal', 'Undo'), run: () => void restoreEntry(id).catch(fail) });
}
/** Puts entries in another book. Everything else about them stays as it was. */
export async function moveEntries(ids: string[], to: string) {
  const from: Record<string, string> = {};
  const put = async (id: string, bookId: string) => {
    const e = get().entries[id];
    if (!e || e.deletedAt || e.bookId === bookId || !get().books[bookId]) return;
    from[id] = e.bookId;
    await saveEntry({ ...e, bookId });
  };
  for (const id of ids) await put(id, to);
  const moved = Object.entries(from);
  if (!moved.length) return;
  toast(t(`${moved.length} entri dipindahkan ke ${get().books[to].name}`, `${amount(moved.length, '', 'entry', 'entries')} moved to ${get().books[to].name}`), {
    label: t('Batal', 'Undo'),
    run: () => void (async () => { for (const [id, book] of moved) await put(id, book); })().catch(fail),
  });
}
export async function restoreEntry(id: string) {
  const { deletedAt: _, ...e } = get().entries[id];
  const books = get().books;
  await saveEntry({ ...e, bookId: books[e.bookId] ? e.bookId : Object.keys(books)[0] });
}
export async function eraseEntry(id: string) {
  const e = get().entries[id];
  if (!e) return;
  await native.deleteDoc({ type: 'entry', id });
  set((s) => {
    const { [id]: _, ...entries } = s.entries;
    return { entries };
  });
  await dropFiles(filesOf(e));
}
async function emptyOldTrash() {
  const limit = Date.now() - 30 * 864e5;
  for (const e of Object.values(get().entries)) if (e.deletedAt && e.deletedAt < limit) await eraseEntry(e.id).catch(() => {});
}

export async function saveBook(b: Book) {
  const old = get().books[b.id];
  const next = { ...b, updatedAt: Date.now() };
  await native.saveDoc({ type: 'book', id: b.id, json: JSON.stringify(next) });
  set((s) => ({ books: { ...s.books, [b.id]: next } }));
  if (old) {
    const kept = new Set(coverFiles(next.cover));
    await dropFiles(coverFiles(old.cover).filter((f) => !kept.has(f)));
  }
}
export async function newBook(name: string) {
  const colors = ['#2f6f6a', '#6a4c93', '#c98a2b', '#a8445a', '#2c5c93', '#b9583f'];
  const n = Object.keys(get().books).length;
  const b: Book = { id: newId(), name, cover: cover(colors[n % colors.length], ['stars', 'arches', 'grid', 'waves', 'compass'][n % 5]), createdAt: Date.now(), updatedAt: Date.now() };
  await saveBook(b);
  return b;
}
/** Removes a book. Its entries go to the trash, where each can be brought back. */
export async function deleteBook(id: string) {
  const b = get().books[id];
  for (const e of Object.values(get().entries)) if (e.bookId === id && !e.deletedAt) await saveEntry({ ...e, deletedAt: Date.now() });
  await native.deleteDoc({ type: 'book', id });
  set((s) => {
    const { [id]: _, ...books } = s.books;
    return { books };
  });
  await dropFiles(coverFiles(b.cover));
}

export async function saveSettings(p: Partial<Settings>) {
  const settings = { ...get().settings, ...p };
  set({ settings });
  await native.saveDoc({ type: 'settings', json: JSON.stringify(settings) });
}
/** A new question each day, once this one is answered, and each time another is asked for. None comes back until all have been seen. */
export function nextQuestion(force = false) {
  const { asked, myPrompts, packsOff } = get().settings;
  const day = dayKey(Date.now());
  const done = answered(live(get().entries));
  if (!force && asked?.day === day && unanswered(asked.turn, done, myPrompts, packsOff) === asked.turn) return;
  // The first one depends on the day, so two phones don't start alike.
  const turn = unanswered(asked ? asked.turn + 1 : Math.floor(Date.now() / 864e5) % ALL_PROMPTS.length, done, myPrompts, packsOff);
  void saveSettings({ asked: { turn, day } }).catch(fail);
}
export async function applyReminder(r: Settings['reminder']) {
  const { myPrompts, packsOff } = get().settings;
  const prompts = promptsFrom(Math.floor(Math.random() * 1e4), answered(live(get().entries)), myPrompts, packsOff);
  await native.setReminder({ on: r.on, times: timesOf(r).join(','), prompts: prompts.map((p) => p.replace(/\n/g, ' ')).join('\n') });
  await saveSettings({ reminder: r });
}

export async function saveDraft(d?: Draft) {
  set({ draft: d });
  if (d) await native.saveDoc({ type: 'draft', json: JSON.stringify(d) });
  else await native.deleteDoc({ type: 'draft' });
}

// ---------- Lists ----------

export const blankEntry = (bookId?: string, at = Date.now()): Entry => {
  const now = Date.now();
  const books = Object.values(get().books).sort((a, b) => a.createdAt - b.createdAt);
  const last = Object.values(get().entries).sort((a, b) => b.createdAt - a.createdAt).find((e) => get().books[e.bookId]);
  return { id: newId(), bookId: bookId ?? last?.bookId ?? books[0].id, at, text: '', media: [], songs: [], links: [], tags: [], stickers: [], createdAt: now, updatedAt: now };
};
export const live = (entries: Record<string, Entry>, bookId?: string) =>
  Object.values(entries)
    .filter((e) => !e.deletedAt && (!bookId || e.bookId === bookId))
    .sort((a, b) => b.at - a.at);
/** The photos and videos the writer put in. */
export const ownVisuals = (e: Entry) => e.media.filter((m) => m.kind !== 'audio');
/** What an entry is shown with. One without photos of its own borrows the pictures of its links. */
export const visuals = (e: Entry) => {
  const own = ownVisuals(e);
  return own.length ? own : e.links.flatMap((l) => (l.media ? [l.media] : []));
};
/** The small picture that stands for a few entries together. A photo of their own goes before one from a link. */
export const faceOf = (list: Entry[]) => list.flatMap((e) => e.media).find((m) => m.thumb) ?? list.flatMap(visuals).find((m) => m.thumb);
export const isEmpty = (e: Entry) => !e.text.trim() && !e.title?.trim() && !e.media.length && !e.songs.length && !e.links.length && !e.stickers.length && !e.first;
/** The writer's own title, or else the question the entry answers. */
export const titleOf = (e: Entry) => e.title?.trim() || e.prompt || (e.first && firstName(e.first));
export const heading = (e: Entry) => titleOf(e) || e.text.trim().split('\n')[0].slice(0, 90);
export type { Media };
