import { WebPlugin } from '@capacitor/core';
import exifr from 'exifr';
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import type { Staged } from './convert';
import type { Lang } from './lang';
import { newId, webFiles, type AutoBackup, type GalleryItem, type JournalNative, type OldPhoto, type PhoneSong } from './native';
import type { Kind } from './types';
import type { RawMedia } from './when';

/** The journal in a browser, for development. Text and media are kept in IndexedDB. */
export class JournalWeb extends WebPlugin implements JournalNative {
  private talking: ReturnType<typeof setTimeout>[] = [];
  private db = new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('journal', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('docs');
      r.result.createObjectStore('media');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  private picked = new Map<string, File>();
  private gallery: GalleryItem[] = [];
  private staged = new Map<string, Uint8Array>();
  private recorder?: MediaRecorder;
  private voiceId = '';

  private async run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const s = (await this.db).transaction(store, mode).objectStore(store);
    return new Promise((ok, no) => {
      const r = fn(s);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  }
  private async all(store: string): Promise<[string, any][]> {
    const keys = await this.run(store, 'readonly', (s) => s.getAllKeys());
    const vals = await this.run(store, 'readonly', (s) => s.getAll());
    return keys.map((k, i) => [String(k), vals[i]]);
  }
  private async put(name: string, blob: Blob) {
    await this.run('media', 'readwrite', (s) => s.put(blob, name));
    webFiles.set(name, URL.createObjectURL(blob));
  }

  async loadAll() {
    for (const [k, b] of await this.all('media')) if (!webFiles.has(k)) webFiles.set(k, URL.createObjectURL(b));
    const docs = await this.all('docs');
    const of = (p: string) => docs.filter(([k]) => k.startsWith(p)).map(([, v]) => v as string);
    return { base: '', entries: of('entry/'), books: of('book/'), folders: of('folder/'), items: of('item/'), letters: of('letter/'), settings: of('settings/')[0], draft: of('draft/')[0] };
  }
  async saveDoc(o: { type: string; id?: string; json: string }) {
    await this.run('docs', 'readwrite', (s) => s.put(o.json, `${o.type}/${o.id ?? ''}`));
  }
  async deleteDoc(o: { type: string; id?: string }) {
    await this.run('docs', 'readwrite', (s) => s.delete(`${o.type}/${o.id ?? ''}`));
  }
  async deleteMedia(o: { files: string[] }) {
    for (const f of o.files) {
      const b = f.replace(/\.[^.]*$/, '');
      for (const n of [f, `t_${b}.jpg`]) await this.run('media', 'readwrite', (s) => s.delete(n));
    }
  }
  async storage() {
    const e = await navigator.storage.estimate();
    return { used: e.usage ?? 0, free: (e.quota ?? 0) - (e.usage ?? 0) };
  }

  private choose(accept: string, multiple: boolean): Promise<File[]> {
    return new Promise((ok) => {
      const i = document.createElement('input');
      Object.assign(i, { type: 'file', accept, multiple });
      i.onchange = () => ok([...(i.files ?? [])]);
      i.oncancel = () => ok([]);
      i.click();
    });
  }
  private remember(f: File) {
    const uri = 'web:' + newId();
    this.picked.set(uri, f);
    return uri;
  }
  async openGallery() {
    const files = await this.choose('image/*,video/*', true);
    this.gallery = files.map((f) => ({ uri: this.remember(f), kind: (f.type.startsWith('video') ? 'video' : 'image') as Kind, at: f.lastModified }));
    // A browser has no albums, so each type of file stands in for one.
    const kinds = ['all', 'image', 'video', ...new Set(files.map((f) => f.type))];
    const albums = kinds.map((id) => ({ id, name: id.includes('/') ? id.split('/')[1].toUpperCase() : undefined, items: this.inAlbum(id) }));
    return { access: 'all' as const, total: files.length, albums: albums.filter((a) => a.items.length).map(({ items, ...a }) => ({ ...a, cover: items[0].uri, count: items.length })) };
  }
  private inAlbum(id: string) {
    return this.gallery.filter((g) => id === 'all' || g.kind === id || this.picked.get(g.uri)!.type === id);
  }
  async galleryPage(o: { album: string; from: number; count: number }) {
    return { items: this.inAlbum(o.album).slice(o.from, o.from + o.count) };
  }
  private songs: PhoneSong[] = [];
  async phoneSongs(o: { ask?: boolean }) {
    if (o.ask && !this.songs.length) this.songs = (await this.choose('audio/*', true)).map((f) => ({ uri: this.remember(f), title: f.name.replace(/\.[^.]+$/, '') }));
    return { allowed: this.songs.length > 0, songs: this.songs };
  }
  async galleryThumb(o: { uri: string }) {
    return { path: URL.createObjectURL(this.picked.get(o.uri)!) };
  }
  /** For tests: `window.old` stands in for the phone's photos, and `window.pick` for what is chosen in Google Photos. */
  private olds = () => (window as { old?: { access?: 'all' | 'some' | 'none'; phone?: OldPhoto[] } }).old ?? {};
  private cloud: OldPhoto[] = [];
  async oldPhotos() {
    return { access: this.olds().access ?? ('all' as const), phone: this.olds().phone ?? [], google: [...this.cloud], size: this.cloud.length * 180_000 };
  }
  async oldPicture(o: { uri: string }) {
    return { path: o.uri };
  }
  async pickOldPhotos() {
    const chosen = (window as { pick?: { url: string; at: number }[] }).pick ?? [];
    let added = 0;
    for (const { url, at } of chosen) {
      const id = `g${url.length}-${at}`;
      if (!at || this.cloud.some((c) => c.id === id)) continue;
      const blob = await (await fetch(url)).blob();
      webFiles.set(`${id}.jpg`, URL.createObjectURL(blob));
      this.picked.set(`web:${id}.jpg`, new File([blob], `${id}.jpg`, { type: blob.type }));
      this.cloud.push({ id, uri: url, file: `${id}.jpg`, kind: 'image', at });
      added++;
    }
    const undated = chosen.filter((c) => !c.at).length;
    return { picked: chosen.length, added, same: chosen.length - added - undated, undated };
  }
  async dropOldPhotos(o: { ids: string[] }) {
    this.cloud = this.cloud.filter((c) => !o.ids.includes(c.id));
  }
  async saveOldPhoto(o: { uri: string } | { file: string }) {
    this.download('uri' in o ? o.uri : webFiles.get(o.file)!, 'gambar.jpg');
  }
  async pickFiles(o: { type: string; multiple?: boolean }) {
    const accept = o.type === 'audio' ? 'audio/*' : o.type === 'image' ? 'image/*' : 'image/*,video/*,audio/*';
    return { uris: (await this.choose(accept, !!o.multiple)).map((f) => this.remember(f)) };
  }
  async importMedia(o: { uri: string; id: string }) {
    if (!this.picked.has(o.uri)) {
      const b = await (await fetch(o.uri)).blob();
      return this.store(new File([b], 'gambar.jpg', { type: b.type }), o.id);
    }
    return this.store(this.picked.get(o.uri)!, o.id);
  }

  private async store(f: File, id: string, keep?: string): Promise<RawMedia> {
    const kind: Kind = f.type.startsWith('video') ? 'video' : f.type.startsWith('audio') ? 'audio' : 'image';
    const file = keep ?? id + (f.name.match(/\.[a-z0-9]+$/i)?.[0].toLowerCase() ?? '');
    await this.put(file, f);
    const m: RawMedia = { id, file, kind, name: f.name, size: f.size, modified: f.lastModified };
    if (kind === 'image') {
      const x = await exifr.parse(f, { reviveValues: false, gps: true }).catch(() => null);
      if (x?.DateTimeOriginal) m.exifDate = x.DateTimeOriginal;
      if (x?.latitude != null) Object.assign(m, { lat: x.latitude, lon: x.longitude });
      const bmp = await createImageBitmap(f).catch(() => null);
      if (bmp) Object.assign(m, { w: bmp.width, h: bmp.height, thumb: await this.thumb(bmp, bmp.width, bmp.height, id) });
    } else {
      const el = document.createElement(kind);
      el.src = webFiles.get(file)!;
      el.preload = 'auto';
      await new Promise((ok) => {
        el.onloadeddata = el.onerror = ok;
        setTimeout(ok, 3000);
      });
      if (Number.isFinite(el.duration)) m.duration = el.duration * 1000;
      if (el instanceof HTMLVideoElement && el.videoWidth) {
        Object.assign(m, { w: el.videoWidth, h: el.videoHeight, thumb: await this.thumb(el, el.videoWidth, el.videoHeight, id) });
      }
    }
    return m;
  }
  private async thumb(s: CanvasImageSource, w: number, h: number, id: string) {
    const k = Math.min(1, 720 / Math.max(w, h));
    const c = new OffscreenCanvas(Math.max(1, w * k), Math.max(1, h * k));
    c.getContext('2d')!.drawImage(s, 0, 0, c.width, c.height);
    await this.put(`t_${id}.jpg`, await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 }));
    return `t_${id}.jpg`;
  }

  async capture(o: { kind: 'image' | 'video'; id: string }) {
    const [f] = await this.choose(o.kind + '/*', false);
    return f ? { media: { ...(await this.store(f, o.id)), captured: Date.now() } } : {};
  }
  /** For tests: text left in local storage stands in for the camera screen. */
  async takeSnap() {
    return { media: [], text: '', gallery: false, ...JSON.parse(localStorage.getItem('snap') ?? '{}') };
  }
  async clearSnap() {
    localStorage.removeItem('snap');
  }
  async recoverCapture() {
    return {};
  }
  async startVoice(o: { id: string }) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.voiceId = o.id;
    this.recorder = new MediaRecorder(stream);
    this.recorder.start();
  }
  async canTalk() {
    return { can: !this.voice(), engine: true };
  }
  /** For tests: `window.noModel` is what is known about the missing model. */
  private voice = () => (window as { noModel?: { done: number; free: boolean; stop?: boolean } }).noModel;
  async voiceFile() {
    const v = this.voice();
    return { ready: !v, getting: false, done: v?.done ?? 0, online: true, free: v?.free ?? true };
  }
  async getVoiceFile() {
    const v = this.voice()!;
    v.stop = false;
    while (v.done < 483527216) {
      await new Promise((r) => setTimeout(r, 200));
      if (v.stop) throw new Error('stopped');
      v.done = Math.min(483527216, v.done + 5e7);
      this.notifyListeners('progress', { task: 'voice', done: v.done, total: 483527216 });
    }
    delete (window as { noModel?: object }).noModel;
  }
  async stopVoiceFile() {
    this.voice()!.stop = true;
  }
  /** For tests: says the same thing each time. */
  async startTalk() {
    this.talking = [' Petang tadi aku lepak dekat taman.', ' So the weather memang best gila.'].map((text, i) => setTimeout(() => this.notifyListeners('heard', { text }), 700 * (i + 1)));
  }
  async stopTalk(o: { keep: boolean }) {
    if (!o.keep) this.talking.forEach(clearTimeout);
    setTimeout(() => this.notifyListeners('talked', {}), o.keep ? 900 : 50);
  }
  async voiceLevel() {
    return { level: this.recorder || this.talking.length ? 0.2 + Math.random() * 0.5 : 0 };
  }
  async stopVoice(o: { keep: boolean }) {
    const r = this.recorder;
    this.recorder = undefined;
    if (!r) return {};
    const data = new Promise<Blob>((ok) => (r.ondataavailable = (e) => ok(e.data)));
    r.stop();
    r.stream.getTracks().forEach((t) => t.stop());
    if (!o.keep) return {};
    const f = new File([await data], 'suara.webm', { type: 'audio/webm' });
    return { media: { ...(await this.store(f, this.voiceId)), captured: Date.now() } };
  }

  async locate() {
    const p = await new Promise<GeolocationPosition>((ok, no) => navigator.geolocation.getCurrentPosition(ok, no));
    return { lat: p.coords.latitude, lon: p.coords.longitude };
  }
  async placeName(o: { lat: number; lon: number }) {
    return o;
  }
  async searchPlaces() {
    return { places: [] };
  }
  async searchSongs(o: { term: string }) {
    const r = await fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=25&country=MY&term=${encodeURIComponent(o.term)}`);
    return { json: await r.text() };
  }
  async readPage(o: { url: string }) {
    const r = await fetch(o.url);
    return { url: r.url, text: await r.text() };
  }
  lookPage(o: { url: string }) {
    return this.readPage(o);
  }
  async pickPage(o: { url: string }) {
    const page = await this.readPage(o);
    return { ...page, image: page.text.match(/<img[^>]*src="([^"]+)"/)?.[1] };
  }
  async keepImage(o: { url: string; id: string }) {
    const b = await (await fetch(o.url)).blob();
    return this.store(new File([b], 'gambar.' + b.type.split('/')[1], { type: b.type }), o.id);
  }
  async playVideo(o: { file: string } | { uri: string }) {
    window.open('uri' in o ? URL.createObjectURL(this.picked.get(o.uri)!) : webFiles.get(o.file), '_blank');
  }
  async openLink(o: { url: string }) {
    window.open(o.url, '_blank', 'noopener');
  }
  async share(o: { text?: string }) {
    await navigator.clipboard.writeText(o.text ?? '');
  }
  async sendCard(o: { data: string }) {
    this.download(`data:image/jpeg;base64,${o.data}`, 'kad.jpg');
  }
  /** A browser only keeps the pictures, so tests can look at them. */
  private film: { parts: Record<string, string>; scenes?: unknown } = { parts: {} };
  async filmPart(o: { name: string; data: string; first: boolean }) {
    if (o.first) this.film = { parts: {} };
    this.film.parts[o.name] = o.data;
  }
  async makeFilm(o: { scenes: unknown }) {
    this.film.scenes = o.scenes;
    Object.assign(window, { film: this.film });
    for (let done = 0; done <= 100; done += 25) {
      this.notifyListeners('progress', { task: 'film', done, total: 100 });
      await new Promise((r) => setTimeout(r, 200));
    }
    return { path: 'film.mp4' };
  }
  async cancelFilm() {}
  async sendFilm() {}
  private printed: Uint8Array[] = [];
  async bookPart(o: { data: string; first: boolean; end: boolean }) {
    if (o.first) this.printed = [];
    this.printed.push(Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0)));
    return { path: o.end ? URL.createObjectURL(new Blob(this.printed as BlobPart[], { type: 'application/pdf' })) : '-' };
  }
  async bookEnd() {}
  async sendBook(o: { path: string }) {
    this.download(o.path, 'buku.pdf');
    return { saved: true };
  }
  async saveToGallery(o: { file: string }) {
    this.download(webFiles.get(o.file)!, o.file);
  }
  private download(href: string, name: string) {
    Object.assign(document.createElement('a'), { href, download: name }).click();
  }

  async exportBackup(o: { name: string; manifest: string }) {
    const files: Record<string, Uint8Array> = { 'manifest.json': strToU8(o.manifest) };
    const folder: Record<string, string> = { entry: 'data/entries/', book: 'data/books/', folder: 'data/folders/', item: 'data/items/', letter: 'data/letters/' };
    for (const [k, v] of await this.all('docs')) {
      const [type, id] = k.split('/');
      if (type === 'draft') continue;
      files[type === 'settings' ? 'data/settings.json' : `${folder[type]}${id}.json`] = strToU8(v);
    }
    for (const [k, b] of await this.all('media')) if (!k.startsWith('t_')) files['media/' + k] = new Uint8Array(await (b as Blob).arrayBuffer());
    this.download(URL.createObjectURL(new Blob([zipSync(files, { level: 0 }) as BlobPart])), o.name);
    return { files: Object.keys(files).length };
  }
  async openBackup() {
    const [f] = await this.choose('.zip', false);
    if (!f) return {};
    this.staged.clear();
    const list: Staged[] = [];
    for (const [name, data] of Object.entries(unzipSync(new Uint8Array(await f.arrayBuffer())))) {
      if (name.endsWith('/')) continue;
      const id = `s${list.length}`;
      this.staged.set(id, data);
      list.push({ name, id, size: data.length });
    }
    return { files: list };
  }
  async readStaged(o: { ids: string[] }) {
    return { texts: o.ids.map((i) => strFromU8(this.staged.get(i)!)) };
  }
  async adoptStaged(o: { staged: string; file: string; name?: string; kind?: Kind }) {
    const ext = o.file.split('.').pop()!;
    const type = o.kind ?? (/mp4|mov|webm|3gp/.test(ext) ? 'video' : /m4a|mp3|ogg|wav|aac/.test(ext) ? 'audio' : 'image');
    const f = new File([this.staged.get(o.staged)! as BlobPart], o.name ?? o.file, { type: `${type}/${ext === 'jpg' ? 'jpeg' : ext}` });
    return this.store(f, o.file.replace(/\.[^.]*$/, ''), o.file);
  }
  async clearStaged() {
    this.staged.clear();
  }
  async setReminder() {}
  async setLetters(o: object) {
    Object.assign(window, { letters: o });
    return { allowed: true };
  }
  async setWidget() {}
  async addWidget() {}
  private auto: AutoBackup = { on: false, place: '', cloud: false, wifi: true, days: 7, ok: 0, size: 0, entries: 0 };
  async autoBackup() {
    return { ...this.auto };
  }
  async chooseAutoBackup() {
    Object.assign(this.auto, { on: true, place: 'Google Drive', cloud: true });
    return this.autoBackupNow();
  }
  async autoBackupNow() {
    const entries = (await this.all('docs')).filter(([k]) => k.startsWith('entry/')).length;
    Object.assign(this.auto, { ok: Date.now(), size: (await this.storage()).used, entries });
    return { ...this.auto };
  }
  async setAutoBackup(o: { off: true } | { days: number; wifi: boolean }) {
    Object.assign(this.auto, 'off' in o ? { on: false } : o);
    return { ...this.auto };
  }
  async fingerprint() {
    return { ok: false };
  }
  async language(): Promise<{ lang: Lang }> {
    return { lang: (localStorage.getItem('lang') ?? (/^(ms|id)/.test(navigator.language) ? 'ms' : 'en')) as Lang };
  }
  async setLanguage(o: { lang: Lang }) {
    localStorage.setItem('lang', o.lang);
  }
  async freshStart() {
    return { fresh: true };
  }
  async takeLaunch() {
    return {};
  }
}
