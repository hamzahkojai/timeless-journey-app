import { Files, fromDayOne, fromJourney, type Foreign, type Staged } from './convert';
import { dayKey } from './dates';
import { amount, t } from './lang';
import { native, newId } from './native';
import { live, newBook, saveSettings, toast, useApp } from './store';
import { tellPhone } from './letters';
import type { Book, Entry, Folder, Item, Letter, Media, Settings } from './types';
import { tidy } from './when';

const busy = (text: string, done?: number, total?: number) => useApp.setState({ busy: { text, done, total } });

export async function exportAll() {
  const s = useApp.getState();
  const n = live(s.entries).length;
  const stamp = new Date();
  const manifest = { app: 'timeless-journey', version: 1, exportedAt: stamp.toISOString(), entries: Object.keys(s.entries).length, books: Object.keys(s.books).length };
  busy(t('Menyediakan backup', 'Preparing backup'));
  try {
    const time = `${String(stamp.getHours()).padStart(2, '0')}${String(stamp.getMinutes()).padStart(2, '0')}`;
    const r = await native.exportBackup({ name: `timeless-journey-${dayKey(stamp.getTime())}-${time}.zip`, manifest: JSON.stringify(manifest, null, 2) });
    if (!r.files) return;
    await saveSettings({ lastBackup: Date.now() });
    toast(t(`Backup siap dan dah disemak: ${n} entri.`, `Backup done and checked: ${amount(n, '', 'entry', 'entries')}.`));
  } finally {
    useApp.setState({ busy: undefined });
  }
}

export interface ImportResult {
  from: string;
  added: number;
  updated: number;
  same: number;
  missing: number;
}

const parse = (t: string): any => {
  try {
    return JSON.parse(t.replace(/^\uFEFF/, ''));
  } catch {
    return undefined;
  }
};

async function readJson(files: Staged[]) {
  const out: { file: Staged; json: any }[] = [];
  for (let i = 0; i < files.length; i += 100) {
    const part = files.slice(i, i + 100);
    const { texts } = await native.readStaged({ ids: part.map((f) => f.id) });
    texts.forEach((t, k) => out.push({ file: part[k], json: parse(t) }));
    busy(t('Membaca entri', 'Reading entries'), i + part.length, files.length);
  }
  return out;
}

export async function importAll(): Promise<ImportResult | undefined> {
  busy(t('Membuka fail backup', 'Opening the backup file'));
  try {
    const { files } = await native.openBackup();
    if (!files) return undefined;
    const docs = await readJson(files.filter((f) => /\.json$/i.test(f.name) && !/(^|\/)(__MACOSX|\._)/.test(f.name)));
    if (docs.some((d) => d.file.name === 'manifest.json' && d.json?.app === 'timeless-journey')) return await restore(files, docs);
    const dayOne = docs.filter((d) => Array.isArray(d.json?.entries) && d.json.entries.some((e: any) => e?.creationDate));
    if (dayOne.length) {
      const all = dayOne.map((d) => ({ name: d.file.name.split('/').pop()!.replace(/\.json$/i, ''), read: (bookId: string, f: Files) => fromDayOne(d.json, f, bookId) }));
      return await adopt('Day One', files, all);
    }
    const journey = docs.filter((d) => d.json && (d.json.date_journal ?? d.json.dateOfJournal ?? d.json.dateJournal) != null);
    if (journey.length) {
      const read = (bookId: string, f: Files) => journey.map((d) => fromJourney(d.json, f, bookId)).filter((x): x is Foreign => !!x);
      return await adopt('Journey', files, [{ name: 'Journey', read }]);
    }
    throw new Error(t('Format fail ni belum dikenali. Guna ZIP daripada Timeless Journey, Journey atau Day One.', 'This file type isn\'t supported. Use a ZIP from Timeless Journey, Journey or Day One.'));
  } finally {
    await native.clearStaged().catch(() => {});
    useApp.setState({ busy: undefined });
  }
}

/** Puts a Timeless Journey backup back. Whichever copy of an entry was edited last is the one that stays. */
async function restore(files: Staged[], docs: { file: Staged; json: any }[]): Promise<ImportResult> {
  const media = files.filter((f) => /^media\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(f.name));
  for (const [i, f] of media.entries()) {
    busy(t('Memulangkan gambar dan video', 'Restoring photos and videos'), i + 1, media.length);
    await native.adoptStaged({ staged: f.id, file: f.name.slice(6) });
  }
  const s = useApp.getState();
  const r: ImportResult = { from: 'Timeless Journey', added: 0, updated: 0, same: 0, missing: 0 };
  const books = { ...s.books };
  const incoming = docs.filter((d) => /^data\/books\//.test(d.file.name) && d.json?.id && d.json.cover).map((d) => d.json as Book);
  const list = docs.filter((d) => /^data\/entries\//.test(d.file.name) && d.json?.id && Array.isArray(d.json.media)).map((d) => d.json as Entry);
  // A new phone starts with two empty books. They step aside for the real ones.
  if (incoming.length && !Object.keys(s.entries).length) {
    for (const id of Object.keys(books)) {
      if (incoming.some((b) => b.id === id)) continue;
      delete books[id];
      await native.deleteDoc({ type: 'book', id });
    }
  }
  for (const b of incoming) {
    if (books[b.id] && books[b.id].updatedAt >= b.updatedAt) continue;
    await native.saveDoc({ type: 'book', id: b.id, json: JSON.stringify(b) });
    books[b.id] = b;
  }
  const entries = { ...s.entries };
  const have = new Set(media.map((f) => f.name.slice(6)));
  for (const [i, e] of list.entries()) {
    busy(t('Memulangkan entri', 'Restoring entries'), i + 1, list.length);
    r.missing += e.media.filter((m) => !have.has(m.file)).length;
    const old = entries[e.id];
    if (old && old.updatedAt >= e.updatedAt) {
      r.same++;
      continue;
    }
    const next = books[e.bookId] ? e : { ...e, bookId: Object.keys(books)[0] };
    await native.saveDoc({ type: 'entry', id: e.id, json: JSON.stringify(next) });
    entries[e.id] = next;
    if (old) r.updated++;
    else r.added++;
  }
  useApp.setState({ books, entries });
  await bringBack(docs, 'folder', 'folders');
  await bringBack(docs, 'item', 'items');
  await bringBack(docs, 'letter', 'letters');
  await tellPhone().catch(() => {});
  const kept = docs.find((d) => d.file.name === 'data/settings.json')?.json as Settings | undefined;
  if (kept) {
    const mine = useApp.getState().settings;
    const stickers = [...mine.myStickers, ...(kept.myStickers ?? []).filter((k) => !mine.myStickers.some((m) => m.id === k.id))];
    await saveSettings({ name: mine.name || kept.name, font: mine.name ? mine.font : kept.font, myStickers: stickers, kids: [...(mine.kids ?? []), ...(kept.kids ?? []).filter((k) => !mine.kids?.some((m) => m.id === k.id))], palette: mine.palette ?? kept.palette, wall: mine.wall ?? kept.wall, layout: mine.layout ?? kept.layout, myPrompts: [...new Set([...mine.myPrompts, ...(kept.myPrompts ?? [])])] });
  }
  return r;
}

/** The saved folders, what is in them, or the letters. The newer copy stays, as with entries. */
async function bringBack(docs: { file: Staged; json: any }[], type: 'folder' | 'item' | 'letter', key: 'folders' | 'items' | 'letters') {
  const all: Record<string, Folder | Item | Letter> = { ...useApp.getState()[key] };
  for (const d of docs) {
    if (!d.file.name.startsWith(`data/${key}/`) || !d.json?.id || all[d.json.id]?.updatedAt >= d.json.updatedAt) continue;
    await native.saveDoc({ type, id: d.json.id, json: JSON.stringify(d.json) });
    all[d.json.id] = d.json;
  }
  useApp.setState({ [key]: all });
}

async function adopt(from: string, files: Staged[], sources: { name: string; read: (bookId: string, f: Files) => Foreign[] }[]): Promise<ImportResult> {
  const index = new Files(files);
  const r: ImportResult = { from, added: 0, updated: 0, same: 0, missing: 0 };
  for (const src of sources) {
    // Importing the same file twice must not make a second book.
    const known = Object.values(useApp.getState().books).find((b) => b.name === src.name);
    const list = src.read(known?.id ?? '', index).filter((f) => {
      const seen = !!useApp.getState().entries[f.entry.id];
      if (seen) r.same++;
      return !seen;
    });
    if (!list.length) continue;
    const book = known ?? (await newBook(src.name));
    const added: Record<string, Entry> = {};
    for (const [i, f] of list.entries()) {
      busy(t(`Memindahkan entri ${from}`, `Bringing in ${from} entries`), i + 1, list.length);
      const media: Media[] = [];
      for (const { staged } of f.files) {
        const ext = staged.name.match(/\.[a-z0-9]{1,8}$/i)?.[0].toLowerCase() ?? '';
        try {
          const m = tidy(await native.adoptStaged({ staged: staged.id, file: newId() + ext, name: staged.name.split('/').pop() }));
          media.push(m);
        } catch {
          r.missing++;
        }
      }
      r.missing += f.missing;
      const e = { ...f.entry, bookId: book.id, media };
      await native.saveDoc({ type: 'entry', id: e.id, json: JSON.stringify(e) });
      added[e.id] = e;
      r.added++;
    }
    useApp.setState((s) => ({ entries: { ...s.entries, ...added } }));
  }
  return r;
}
