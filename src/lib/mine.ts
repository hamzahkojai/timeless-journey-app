import { bringIn } from './add';
import { t } from './lang';
import { pickFromGallery } from './start';
import { dropFiles, fail, saveSettings, toast, useApp } from './store';
import type { Media } from './types';

/** Lets the writer pick pictures for their own stickers, and keeps them. */
export async function addStickers(): Promise<Media[]> {
  const uris = (await pickFromGallery()).slice(0, 20);
  if (!uris.length) return [];
  const all = await bringIn(uris);
  const media = all.filter((m) => m.kind === 'image' && m.thumb);
  const other = all.filter((m) => !media.includes(m));
  if (other.length) void dropFiles(other.map((m) => m.file)).catch(fail);
  if (media.length) await saveSettings({ myStickers: [...media, ...useApp.getState().settings.myStickers] });
  else if (all.length) toast(t('Pilih gambar atau GIF. Video tak boleh jadi stiker.', 'Choose a photo or GIF. Videos can\'t be stickers.'));
  return media;
}

export async function dropSticker(m: Media) {
  await saveSettings({ myStickers: useApp.getState().settings.myStickers.filter((x) => x.id !== m.id) });
  await dropFiles([m.file]);
}
