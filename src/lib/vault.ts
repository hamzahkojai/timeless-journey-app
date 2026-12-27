import { t } from './lang';
import { native, newId } from './native';
import { again, mayTry, preview } from './preview';
import { direct, folderFor, hostOf, isDoor, readHead, REST, STARTERS, trimTitle } from './sort';
import { dropFiles, fail, open, ownVisuals, replace, saveEntry, saveSettings, toast, useApp } from './store';
import type { Folder, Item, Link, Media } from './types';
import { tidy } from './when';

const { getState: get, setState: set } = useApp;

export async function saveFolder(f: Folder) {
  const next = { ...f, updatedAt: Date.now() };
  await native.saveDoc({ type: 'folder', id: f.id, json: JSON.stringify(next) });
  set((s) => ({ folders: { ...s.folders, [f.id]: next } }));
}
export async function newFolder(name: string, face: string, color: string, words: string[] = []) {
  const f: Folder = { id: newId(), name, face, color, words, createdAt: Date.now(), updatedAt: Date.now() };
  await saveFolder(f);
  return f;
}
/** Makes the ready-made folder the first time it is needed. */
async function ensure(id: string) {
  if (get().folders[id]) return id;
  const s = STARTERS.find((x) => x.id === id) ?? STARTERS.find((x) => x.id === REST)!;
  if (!get().folders[s.id]) await saveFolder({ id: s.id, name: s.name, face: s.face, color: s.color, words: [], createdAt: Date.now(), updatedAt: Date.now() });
  return s.id;
}
const placeFor = (i: Pick<Item, 'kind' | 'title' | 'note' | 'url'>) => folderFor(i, Object.values(get().folders), Object.values(get().items), get().settings.foldersOff);

export async function saveItem(i: Item) {
  const old = get().items[i.id];
  const next = { ...i, updatedAt: Date.now() };
  await native.saveDoc({ type: 'item', id: i.id, json: JSON.stringify(next) });
  set((s) => ({ items: { ...s.items, [i.id]: next } }));
  if (old?.media && old.media.file !== next.media?.file) await dropFiles([old.media.file]);
}
export async function deleteItem(id: string) {
  const i = get().items[id];
  if (!i) return;
  await native.deleteDoc({ type: 'item', id });
  set((s) => {
    const { [id]: _, ...items } = s.items;
    return { items };
  });
  if (i.media) await dropFiles([i.media.file]);
}
/** What was inside is sorted again, into the folders that are left. */
export async function deleteFolder(id: string) {
  const inside = Object.values(get().items).filter((i) => i.folderId === id);
  if (STARTERS.some((s) => s.id === id)) await saveSettings({ foldersOff: [...new Set([...(get().settings.foldersOff ?? []), id])] });
  set((s) => {
    const { [id]: _, ...folders } = s.folders;
    return { folders };
  });
  for (const i of inside) await saveItem({ ...i, folderId: await ensure(placeFor(i)), placed: false });
  await native.deleteDoc({ type: 'folder', id });
}

type New = Pick<Item, 'kind'> & Partial<Item>;
/** Saves something in the given folder, or in the one it seems to belong to. */
async function put(n: New, folderId?: string) {
  const now = Date.now();
  const i: Item = { ...n, id: newId(), folderId: await ensure(folderId ?? placeFor(n)), placed: !!folderId, createdAt: now, updatedAt: now };
  await saveItem(i);
  return i;
}
const tell = (i: Item, n = 1) => {
  const f = get().folders[i.folderId];
  toast(n > 1 ? t(`${n} gambar masuk dalam ${f.name}.`, `${n} photos saved in ${f.name}.`) : t(`Masuk dalam ${f.name}.`, `Saved in ${f.name}.`), { label: t('Buka', 'Open'), run: () => showFolder(f.id) });
};
export const showFolder = (id: string) => {
  const top = get().stack.at(-1);
  if (top?.name === 'folder' && top.id === id) return;
  open({ name: 'folder', id });
};

export async function keepLink(url: string, title?: string, folderId?: string, media?: Media) {
  const twin = Object.values(get().items).find((i) => i.url === url);
  if (twin) {
    if (media) await setPicture(twin.id, [media]);
    toast(t(`Link ni dah ada dalam ${get().folders[twin.folderId]?.name ?? t('simpanan', 'your saved things')}.`, `This link is already in ${get().folders[twin.folderId]?.name ?? t('simpanan', 'your saved things')}.`), { label: t('Buka', 'Open'), run: () => showFolder(twin.folderId) });
    return twin;
  }
  const i = await put({ kind: 'link', url, title: trimTitle(title), media }, folderId);
  tell(i);
  void look(i.id).catch(() => {}).then(() => {
    const now = get().items[i.id];
    if (now && !now.media && navigator.onLine !== false) toast(t('Laman ni tak bagi gambar sendiri.', 'This page gives no picture by itself.'), { label: t('Ambil gambar', 'Take a picture'), run: () => void takePicture(i.id).catch(fail) });
  });
  return i;
}
export async function keepPhotos(media: Media[], folderId?: string) {
  let last: Item | undefined;
  for (const m of media) last = await put({ kind: 'photo', media: m }, folderId);
  if (last) tell(last, media.length);
}
export async function keepNote(note: string, folderId?: string) {
  tell(await put({ kind: 'note', note }, folderId));
}

/** Fetches the title and picture of a link. With a title, an item that was sorted by itself may find a better folder. */
export async function look(id: string, sort = true) {
  const was = get().items[id];
  if (!was?.url) return;
  const { title, media, url } = await preview(was.url, !was.media);
  const now = get().items[id];
  if (!now || (now.media && media)) await dropFiles(media ? [media.file] : []);
  if (!now) return;
  const next = { ...now, title: now.title || title, media: now.media ?? media };
  next.tried = next.media ? undefined : again(now.tried);
  if (sort && !now.placed) next.folderId = await ensure(placeFor({ ...next, url }));
  await saveItem(next);
  if (next.folderId === now.folderId) return;
  tell(next);
  const top = get().stack.at(-1);
  if (top?.name === 'folder' && top.id === now.folderId) replace({ name: 'folder', id: next.folderId });
}
/** Links that were saved without a picture get another look, a few at a time. They stay in their folder. */
export async function dress(items: Item[]) {
  for (const i of items.filter((i) => i.url && !i.media && mayTry(i)).slice(0, 12)) await look(i.id, false).catch(() => {});
}
/** A link that is saved in a folder too has its picture there already. */
const kept = (l: Link) => Object.values(get().items).find((i) => i.url === l.url && i.media);
const wanting = (l: Link) => !l.media && (!!kept(l) || mayTry(l));
/** Up to 1.32 a Shopee link got the shop's logo, and the sales talk as its title. Once, both are put right, and the picture is looked for again. */
let shedding = false;
async function shedLogos() {
  if (get().settings.logosShed || shedding) return;
  shedding = true;
  // A picture that was fetched is named after its own file. One the writer chose has another name.
  const clean = <T extends Link>(l: T): T => (/(^|\.)shopee\./.test(hostOf(l.url)) ? { ...l, title: trimTitle(l.title), ...(l.media && l.media.name === l.media.file ? { media: undefined, tried: undefined } : {}) } : l);
  const same = (a: Link, b: Link) => a.title === b.title && a.media === b.media;
  for (const i of Object.values(get().items)) {
    if (!i.url) continue;
    const c = clean(i as Item & Link);
    if (!same(c, i as Link)) await saveItem(c);
  }
  for (const e of Object.values(get().entries)) {
    const links = e.links.map(clean);
    if (links.some((l, k) => !same(l, e.links[k]))) await saveEntry({ ...e, title: trimTitle(e.title), links });
  }
  await saveSettings({ logosShed: true });
}
let left = 20;
/** Entries wear their link's picture, so those written before have it looked for too. A few each time the app is open. */
export async function dressEntries() {
  if (get().stack.some((s) => s.name === 'editor')) return;
  await shedLogos();
  for (const e of Object.values(get().entries)) {
    if (e.deletedAt || ownVisuals(e).length || !e.links.some(wanting)) continue;
    // What is being written must not change underneath.
    if (left <= 0 || get().stack.some((s) => s.name === 'editor')) return;
    left--;
    await dressEntry(e.id).catch(() => {});
  }
}
/** The same for the links of an entry. */
export async function dressEntry(id: string) {
  for (const { url } of get().entries[id]?.links.filter(wanting) ?? []) {
    const twin = kept({ url });
    const { title, media } = twin ?? await preview(url).catch(() => ({ title: undefined, media: undefined }));
    const e = get().entries[id];
    if (!e?.links.some((l) => l.url === url && !l.media)) await dropFiles(media ? [media.file] : []);
    else await saveEntry({ ...e, links: e.links.map((l) => (l.url === url ? { ...l, title: l.title || title, media, tried: media ? undefined : again(l.tried) } : l)) });
  }
}
/** Opens the page of a link inside the app, and keeps the picture the writer took there. */
export async function takePicture(id: string) {
  const i = get().items[id];
  if (!i?.url) return;
  // A short link is followed first, so the page of the thing itself opens.
  const at = await native.readPage({ url: i.url }).then((p) => direct(p.url)).catch(() => i.url!);
  const page = await native.pickPage({ url: at });
  if (!page.image) return;
  const media = tidy(await native.keepImage({ url: page.image, id: newId(), from: page.url }));
  const { title } = readHead(page.text ?? '', page.url ?? i.url);
  if (!i.title && title && !isDoor(title, page.url)) await saveItem({ ...get().items[id], title });
  await setPicture(id, [media]);
}
/** A picture of the writer's own choice, for a link whose page has none or a poor one. */
export async function setPicture(id: string, media: Media[]) {
  const pic = media.find((m) => m.kind === 'image');
  const i = get().items[id];
  if (pic && i) await saveItem({ ...i, media: pic, tried: undefined });
  await dropFiles(media.filter((m) => m !== pic || !i).map((m) => m.file));
}

export async function moveItem(i: Item, folderId: string) {
  await saveItem({ ...i, folderId: await ensure(folderId), placed: true });
}

/** Text shared from another app: usually a title and a link. */
export const linkIn = (text = '') => text.match(/https?:\/\/[^\s<>"]+/i)?.[0].replace(/[).,!?]+$/, '');

/** Anything whose folder is missing goes to one that exists, so nothing is ever out of sight. */
export async function mend() {
  for (const i of Object.values(get().items)) if (!get().folders[i.folderId]) await saveItem({ ...i, folderId: await ensure(placeFor(i)), placed: false });
}
