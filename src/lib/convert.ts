import type { Entry, Link } from './types';

/** A file unpacked from a backup ZIP. */
export interface Staged {
  name: string;
  id: string;
  size: number;
}

/** An entry from another app. `files` are matched to unpacked files by the caller. */
export interface Foreign {
  entry: Entry;
  files: { staged: Staged; at?: number }[];
  missing: number;
}

type Json = Record<string, any>;

const num = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN);
const time = (v: unknown) => {
  const n = num(v);
  if (Number.isFinite(n)) return n < 1e11 ? n * 1000 : n;
  return typeof v === 'string' ? Date.parse(v) : NaN;
};
const place = (lat: unknown, lon: unknown, name?: string, address?: string) => {
  const [a, o] = [num(lat), num(lon)];
  const ok = Math.abs(a) <= 90 && Math.abs(o) <= 180 && !(a === 0 && o === 0);
  if (!ok && !name && !address) return undefined;
  return { ...(ok ? { lat: a, lon: o } : {}), name: name || address, address };
};

export function plain(html: string): string {
  const t = html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|blockquote|li|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '');
  const named: Json = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return t
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
      if (e[0] !== '#') return named[e.toLowerCase()] ?? all;
      const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const blank = (id: string, bookId: string, at: number): Entry => ({
  id, bookId, at, text: '', media: [], songs: [], links: [], tags: [], stickers: [], createdAt: at, updatedAt: at,
});
const cleanId = (prefix: string, id: unknown, at: number) => (prefix + String(id ?? at)).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
const base = (p: string) => p.split(/[\\/]/).pop()!;

export class Files {
  private byName = new Map<string, Staged>();
  constructor(all: Staged[]) {
    for (const f of all) this.byName.set(base(f.name).toLowerCase(), f);
  }
  find(name: string) {
    return this.byName.get(base(name).toLowerCase());
  }
}

/** Journey (journey.cloud): one JSON file for each entry, with its photos beside it. */
export function fromJourney(j: Json, files: Files, bookId: string): Foreign | undefined {
  const at = time(j.date_journal ?? j.dateOfJournal ?? j.dateJournal);
  if (!Number.isFinite(at)) return undefined;
  const e = blank(cleanId('jn-', j.id, at), bookId, at);
  const mod = time(j.date_modified ?? j.updatedAt ?? j.dateModified);
  if (Number.isFinite(mod)) e.updatedAt = mod;
  const text = String(j.text ?? '');
  e.text = j.type === 'markdown' ? text.trim() : plain(text);
  const loc: Json = j.location ?? {};
  e.place = place(j.lat ?? loc.lat, j.lon ?? loc.lng ?? loc.lon, undefined, j.address || loc.address || loc.name || undefined);
  e.tags = Array.isArray(j.tags) ? j.tags.map(String) : [];
  e.fav = Boolean(j.favourite ?? j.isFavorite ?? j.favorite) || undefined;
  if (j.music_title) e.songs = [{ title: String(j.music_title), artist: j.music_artist ? String(j.music_artist) : undefined }];
  const list: unknown[] = [j.photos, j.attachments, j.videos, j.audios].flatMap((x) => (Array.isArray(x) ? x : []));
  const names = list.map((x) => (typeof x === 'string' ? x : (x as Json)?.name ?? (x as Json)?.file ?? (x as Json)?.filename ?? '')).filter(Boolean);
  return { entry: e, ...match([...new Set(names)], files) };
}

/** Day One: one JSON file for each journal, with the media named by checksum. */
export function fromDayOne(j: Json, files: Files, bookId: string): Foreign[] {
  const out: Foreign[] = [];
  for (const d of j.entries as Json[]) {
    const at = time(d.creationDate);
    if (!Number.isFinite(at)) continue;
    const e = blank(cleanId('d1-', d.uuid, at), bookId, at);
    const mod = time(d.modifiedDate);
    if (Number.isFinite(mod)) e.updatedAt = mod;
    e.text = String(d.text ?? '')
      .replace(/!\[[^\]]*\]\(dayone-moment:[^)]*\)\n*/g, '')
      .replace(/\\([.\-!()[\]#+*_])/g, '$1')
      .trim();
    const l: Json = d.location ?? {};
    e.place = place(l.latitude, l.longitude, [l.placeName, l.localityName].filter(Boolean).join(', '));
    e.tags = Array.isArray(d.tags) ? d.tags.map(String) : [];
    e.fav = Boolean(d.starred) || undefined;
    const names = [d.photos, d.videos, d.audios]
      .flatMap((x) => (Array.isArray(x) ? x : []))
      .map((m: Json) => `${m.md5}.${m.type ?? m.format ?? 'jpeg'}`);
    out.push({ entry: e, ...match(names, files) });
  }
  return out;
}

function match(names: string[], files: Files) {
  const found = names.map((n) => files.find(n)).filter((x): x is Staged => !!x);
  return { files: found.map((staged) => ({ staged })), missing: names.length - found.length };
}

export const cleanLink = (raw: string): Link | undefined => {
  const t = raw.trim();
  if (!t || /\s/.test(t)) return undefined;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? { url: u.href } : undefined;
  } catch {
    return undefined;
  }
};
