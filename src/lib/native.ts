import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { Staged } from './convert';
import type { Lang } from './lang';
import type { Kind } from './types';
import type { RawMedia } from './when';

export interface GalleryItem {
  uri: string;
  kind: Kind;
  at: number;
  duration?: number;
}
/** A photo that is not in the journal: on the phone (`uri`), or picked from Google Photos (`uri`, and `file` for the small copy). */
export interface OldPhoto {
  id: string;
  kind: 'image' | 'video';
  at: number;
  uri?: string;
  file?: string;
  duration?: number;
}
export interface Album {
  /** "all", "liked", "image" and "video" are the phone's own groups. Any other is a folder, which has a name. */
  id: string;
  name?: string;
  cover: string;
  count: number;
}
export interface PhoneSong {
  uri: string;
  title: string;
  artist?: string;
  album?: string;
  duration?: number;
}
export interface Progress {
  task: 'import' | 'export' | 'verify' | 'unpack' | 'film' | 'voice';
  done: number;
  total: number;
}
export interface FoundPlace {
  lat?: number;
  lon?: number;
  name?: string;
  address?: string;
}
export interface Launch {
  action?: 'share' | 'write' | 'video' | 'photo' | 'voice' | 'entry' | 'letter' | 'settings' | 'snap';
  id?: string;
  uris?: string[];
  text?: string;
  subject?: string;
  prompt?: string;
}
/** The backup that makes itself. `ok` is when it last worked, and 0 when it never has. */
export interface AutoBackup {
  on: boolean;
  place: string;
  /** Kept outside the phone, so it lives on when the phone doesn't. */
  cloud: boolean;
  wifi: boolean;
  days: number;
  ok: number;
  size: number;
  entries: number;
  error?: string;
}
type DocType = 'entry' | 'book' | 'folder' | 'item' | 'letter' | 'settings' | 'draft';

/** The methods of JournalPlugin.java. native-web.ts answers the same calls in a browser. */
export interface JournalNative {
  loadAll(): Promise<{ base: string; entries: string[]; books: string[]; folders?: string[]; items?: string[]; letters?: string[]; settings?: string; draft?: string }>;
  saveDoc(o: { type: DocType; id?: string; json: string }): Promise<void>;
  deleteDoc(o: { type: DocType; id?: string }): Promise<void>;
  deleteMedia(o: { files: string[] }): Promise<void>;
  storage(): Promise<{ used: number; free: number }>;
  openGallery(o: { more?: boolean }): Promise<{ access: 'all' | 'some' | 'none'; total: number; albums: Album[] }>;
  galleryPage(o: { album: string; from: number; count: number }): Promise<{ items: GalleryItem[] }>;
  galleryThumb(o: { uri: string }): Promise<{ path: string }>;
  importMedia(o: { uri: string; id: string }): Promise<RawMedia>;
  /** Photos within `near` days of today's date in other years, and all small copies from Google Photos. Never asks for permission. */
  oldPhotos(o: { near: number }): Promise<{ access: 'all' | 'some' | 'none'; phone: OldPhoto[]; google: OldPhoto[]; size: number }>;
  oldPicture(o: { uri: string; max: number }): Promise<{ path: string }>;
  /** Opens the phone's photo picker, and keeps a small copy of each photo that is chosen. */
  pickOldPhotos(): Promise<{ picked: number; added: number; same: number; undated: number }>;
  dropOldPhotos(o: { ids: string[] }): Promise<void>;
  saveOldPhoto(o: { uri: string } | { file: string }): Promise<void>;
  pickFiles(o: { type: 'media' | 'image' | 'audio'; multiple?: boolean }): Promise<{ uris: string[] }>;
  capture(o: { kind: 'image' | 'video'; id: string }): Promise<{ media?: RawMedia }>;
  /** What was caught from the home screen widget, and is waiting for a page. */
  takeSnap(): Promise<{ media: RawMedia[]; text: string; gallery: boolean }>;
  clearSnap(): Promise<void>;
  recoverCapture(): Promise<{ media?: RawMedia }>;
  startVoice(o: { id: string }): Promise<void>;
  voiceLevel(): Promise<{ level: number }>;
  stopVoice(o: { keep: boolean }): Promise<{ media?: RawMedia }>;
  /** `free`: the internet right now doesn't cost by the megabyte, as with Wi-Fi. `done`: bytes that came in before. */
  voiceFile(): Promise<{ ready: boolean; getting: boolean; done: number; online: boolean; free: boolean }>;
  /** Downloads the speech model, and ends when it is whole. */
  getVoiceFile(o: { paid: boolean }): Promise<void>;
  stopVoiceFile(): Promise<void>;
  /** `engine`: this phone could write what is said. `can`: it also has the model for it. */
  canTalk(): Promise<{ can: boolean; engine: boolean }>;
  /** Words come as 'heard' events until one 'talked' event. */
  startTalk(): Promise<void>;
  stopTalk(o: { keep: boolean }): Promise<void>;
  locate(o: { quiet?: boolean }): Promise<FoundPlace>;
  placeName(o: { lat: number; lon: number }): Promise<FoundPlace>;
  /** Places anywhere in the world by name, from the phone's own map service. Needs internet. */
  searchPlaces(o: { term: string; lat?: number; lon?: number }): Promise<{ places: FoundPlace[] }>;
  phoneSongs(o: { ask?: boolean }): Promise<{ allowed: boolean; songs: PhoneSong[] }>;
  searchSongs(o: { term: string }): Promise<{ json: string }>;
  readPage(o: { url: string }): Promise<{ url: string; text: string }>;
  /** The page through a hidden browser. `image` is the biggest picture near its top. */
  lookPage(o: { url: string }): Promise<{ url: string; text: string; image?: string }>;
  /** The link opened for the writer, who takes the picture they see. Without `image`, they closed it. */
  pickPage(o: { url: string }): Promise<{ url?: string; text?: string; image?: string }>;
  /** `from` is the page the picture is on. */
  keepImage(o: { url: string; id: string; from?: string }): Promise<RawMedia>;
  playVideo(o: { file: string } | { uri: string }): Promise<void>;
  openLink(o: { url: string }): Promise<void>;
  share(o: { files: string[]; text?: string }): Promise<void>;
  /** A finished card as a JPEG in base64. */
  sendCard(o: { data: string; to: 'share' | 'gallery' }): Promise<void>;
  /** Pictures for the film, one at a time. `first` clears what the last film left. */
  filmPart(o: { name: string; data: string; first: boolean }): Promise<void>;
  makeFilm(o: { scenes: { still?: string; clip?: string; over?: string; ms: number }[]; song?: string; songFrom?: number }): Promise<{ path: string }>;
  cancelFilm(): Promise<void>;
  /** The next bytes of a PDF book. `first` starts a new file and gives back where it is. */
  bookPart(o: { name: string; data: string; first: boolean; end: boolean }): Promise<{ path: string }>;
  /** No more will come, whether the book was finished or not. */
  bookEnd(): Promise<void>;
  sendBook(o: { path: string; to: 'share' | 'files' }): Promise<{ saved?: boolean }>;
  sendFilm(o: { path: string; to: 'share' | 'gallery' }): Promise<void>;
  saveToGallery(o: { file: string }): Promise<void>;
  exportBackup(o: { name: string; manifest: string }): Promise<{ files?: number }>;
  /** Resolves with nothing when no place was chosen. */
  chooseAutoBackup(): Promise<Partial<AutoBackup>>;
  autoBackupNow(): Promise<AutoBackup>;
  autoBackup(): Promise<AutoBackup>;
  setAutoBackup(o: { off: true } | { days: number; wifi: boolean }): Promise<AutoBackup>;
  openBackup(): Promise<{ files?: Staged[] }>;
  readStaged(o: { ids: string[] }): Promise<{ texts: string[] }>;
  adoptStaged(o: { staged: string; file: string; name?: string; kind?: Kind }): Promise<RawMedia>;
  clearStaged(): Promise<void>;
  setReminder(o: { on: boolean; times: string; prompts: string }): Promise<void>;
  setWidget(o: { day: string; today: string; next: string; photos: boolean }): Promise<void>;
  addWidget(o: { kind: 'memory' | 'capture' }): Promise<void>;
  /** The language the app was last set to. On a new install, the phone's own. */
  language(): Promise<{ lang: Lang }>;
  setLanguage(o: { lang: Lang }): Promise<void>;
  fingerprint(): Promise<{ ok: boolean }>;
  /** Every sealed letter, and the day each may be opened. */
  setLetters(o: { list: { id: string; day: string; title: string; text: string }[]; ask: boolean }): Promise<{ allowed: boolean }>;
  /** False when a widget, a notification or another app opened the journal, or Android restarted the page. */
  freshStart(): Promise<{ fresh: boolean }>;
  takeLaunch(): Promise<Launch>;
  addListener(event: 'progress', fn: (p: Progress) => void): Promise<PluginListenerHandle>;
  addListener(event: 'heard', fn: (h: { text: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'talked', fn: (t: { error?: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'launch', fn: () => void): Promise<PluginListenerHandle>;
}

export const onPhone = Capacitor.isNativePlatform();
export const native = registerPlugin<JournalNative>('Journal', {
  web: () => import('./native-web').then((m) => new m.JournalWeb()),
});

let base = '';
export const setBase = (b: string) => (base = b);
/** In a browser, files live in memory and are found by name. */
export const webFiles = new Map<string, string>();
export const pathUrl = (path: string) => (onPhone ? Capacitor.convertFileSrc(path) : path);
const url = (folder: string, file: string) => (onPhone ? pathUrl(`${base}/${folder}/${file}`) : (webFiles.get(file) ?? ''));

export const src = {
  thumb: (m: { file: string; thumb?: string }) => (m.thumb ? url('thumbs', m.thumb) : ''),
  full: (m: { file: string; view?: string }) => (m.view ? url('thumbs', m.view) : url('media', m.file)),
  file: (m: { file: string }) => url('media', m.file),
  old: (file: string) => url('throwback', file),
  /** The same file, as the phone finds it. */
  oldPath: (file: string) => (onPhone ? `file://${base}/throwback/${file}` : `web:${file}`),
};

export const newId = () => Date.now().toString(36) + '-' + crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36), '');
export const message = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e));
