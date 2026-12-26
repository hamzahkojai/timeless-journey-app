import { t } from './lang';
import { native, newId } from './native';
import { folderFor, hostOf, oembed, readHead, REST, STARTERS } from './sort';
import { dropFiles, open, replace, saveSettings, toast, useApp } from './store';
import type { Folder, Item, Media } from './types';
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

export async function keepLink(url: string, title?: string, folderId?: string) {
  const twin = Object.values(get().items).find((i) => i.url === url);
  if (twin) {
    toast(t(`Link ni dah ada dalam ${get().folders[twin.folderId]?.name ?? t('simpanan', 'your saved things')}.`, `This link is already in ${get().folders[twin.folderId]?.name ?? t('simpanan', 'your saved things')}.`), { label: t('Buka', 'Open'), run: () => showFolder(twin.folderId) });
    return twin;
  }
  const i = await put({ kind: 'link', url, title }, folderId);
  tell(i);
  void look(i.id).catch(() => {});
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
export async function look(id: string) {
  const { url } = get().items[id];
  if (!url) return;
  let at = url;
  let title: string | undefined;
  let image: string | undefined;
  const short = async (u: string) => {
    const api = oembed(u);
    if (!api) return;
    const r = JSON.parse((await native.readPage({ url: api })).text);
    title = r.title || undefined;
    image = r.thumbnail_url;
  };
  await short(url).catch(() => {});
  if (!title) {
    const page = await native.readPage({ url });
    at = page.url;
    if (hostOf(at) !== hostOf(url)) await short(at).catch(() => {});
    if (!title) ({ title, image } = readHead(page.text, at));
  }
  // A sign-in page says nothing about the link itself.
  if (title && /^(log ?in|sign ?in|instagram|facebook|tiktok.*|just a moment.*|access denied)$/i.test(title)) title = undefined;
  const pic = image ? await native.keepImage({ url: image, id: newId() }).then(tidy).catch(() => undefined) : undefined;
  const now = get().items[id];
  if (!now) return void (pic && native.deleteMedia({ files: [pic.file] }).catch(() => {}));
  const next = { ...now, title: now.title || title, media: now.media ?? pic };
  if (!now.placed) next.folderId = await ensure(placeFor({ ...next, url: at }));
  await saveItem(next);
  if (next.folderId === now.folderId) return;
  tell(next);
  const top = get().stack.at(-1);
  if (top?.name === 'folder' && top.id === now.folderId) replace({ name: 'folder', id: next.folderId });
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
