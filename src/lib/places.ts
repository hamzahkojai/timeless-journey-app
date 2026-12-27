import { decompress } from 'fzstd';
import packed from '../assets/places.zst?url';
import type { Place } from './types';

/**
 * Names of about 245,000 places in Malaysia, Singapore and Brunei, kept in the app so they are found at once and without internet.
 * The file is made by tools/places/pack.py, which also sets this order.
 */
export const KINDS = ['mall', 'food', 'nature', 'fun', 'stay', 'pray', 'health', 'school', 'travel', 'office', 'shop'] as const;
export type Kind = (typeof KINDS)[number];

export interface Spot {
  name: string;
  town: string;
  kind: Kind;
  /** A mall that the shops inside name themselves after. */
  big: boolean;
  lat: number;
  lon: number;
  /** Metres from where we look. */
  far?: number;
}
export interface Atlas {
  names: string[];
  /** The same names, ready to be compared. */
  plain: string[];
  towns: string[];
  plainTowns: string[];
  town: Uint16Array;
  kind: Uint8Array;
  lat: Float32Array;
  lon: Float32Array;
}
type At = { lat?: number; lon?: number };

const SOUTH = 0.8, WEST = 99.5, CELL = 0.02, BIG = 64;

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f'’`]/g, '').toLowerCase();

export function unpack(raw: Uint8Array): Atlas {
  const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const cells = v.getUint32(0, true), n = v.getUint32(4, true);
  const column = (c: number, i: number) => v.getUint16(8 + (c * cells + i) * 2, true);
  const at = 8 + cells * 6;
  const [towns, names] = new TextDecoder().decode(raw.subarray(at + n * 5)).split('\0').map((s) => s.split('\n'));
  const a: Atlas = { names, plain: names.map(plain), towns, plainTowns: towns.map(plain), town: new Uint16Array(n), kind: raw.slice(at + n * 2, at + n * 3), lat: new Float32Array(n), lon: new Float32Array(n) };
  for (let c = 0, i = 0; c < cells; c++) {
    for (const end = i + column(2, c); i < end; i++) {
      a.town[i] = raw[at + n * 3 + i] + raw[at + n * 4 + i] * 256;
      a.lat[i] = SOUTH + (column(0, c) + (raw[at + i] + 0.5) / 256) * CELL;
      a.lon[i] = WEST + (column(1, c) + (raw[at + n + i] + 0.5) / 256) * CELL;
    }
  }
  return a;
}

let atlas: Promise<Atlas> | undefined;
/** Opened the first time a place is needed, and kept from then on. */
export const openAtlas = () => (atlas ??= fetch(packed).then((r) => r.arrayBuffer()).then((b) => unpack(decompress(new Uint8Array(b)))).catch((x) => { atlas = undefined; throw x; }));

export function metres(aLat: number, aLon: number, bLat: number, bLon: number) {
  const y = (aLat - bLat) * 111_200, x = (aLon - bLon) * 111_200 * Math.cos((aLat * Math.PI) / 180);
  return Math.hypot(x, y);
}

const spot = (a: Atlas, i: number, far?: number): Spot => ({ name: a.names[i], town: a.towns[a.town[i]], kind: KINDS[a.kind[i] % BIG], big: a.kind[i] >= BIG, lat: a.lat[i], lon: a.lon[i], far });
const same = (s: Spot) => plain(s.name) + '|' + s.town;
const once = (all: Spot[]) => { const seen = new Set<string>(); return all.filter((s) => !seen.has(same(s)) && seen.add(same(s))); };

/** What is around a point. A mall comes before the shops inside it, and somewhere to go before a clinic or an office. */
export function around(a: Atlas, lat: number, lon: number, reach = 600, most = 40): Spot[] {
  const found: { s: Spot; rank: number }[] = [];
  const span = reach / 111_000 + 0.0005;
  for (let i = 0; i < a.names.length; i++) {
    if (Math.abs(a.lat[i] - lat) > span || Math.abs(a.lon[i] - lon) > span) continue;
    const far = metres(lat, lon, a.lat[i], a.lon[i]);
    if (far > reach) continue;
    const s = spot(a, i, far);
    found.push({ s, rank: far + (s.big ? -400 : s.kind === 'mall' || s.kind === 'nature' ? -60 : s.kind === 'office' || s.kind === 'health' ? 60 : 0) });
  }
  return once(found.sort((x, y) => x.rank - y.rank).map((x) => x.s)).slice(0, most);
}

/** Words that say what a place is, so "mall" also finds one that is only called VivoCity. */
const SAYS: Record<string, Kind> = { mall: 'mall', hotel: 'stay', masjid: 'pray', surau: 'pray', hospital: 'health', klinik: 'health', sekolah: 'school', school: 'school', taman: 'nature', park: 'nature' };

/** Every word typed has to be in the name, in the town, or say what kind of place it is. */
export function find(a: Atlas, term: string, at?: At, most = 30): Spot[] {
  const words = plain(term).split(/[\s,]+/).filter(Boolean);
  if (!words.length || words.join('').length < 2) return [];
  const whole = words.join(' ');
  const inTown = words.map((w) => (w.length < 3 ? undefined : a.plainTowns.map((t) => t.includes(w))));
  const kinds = words.map((w) => SAYS[w]).filter(Boolean);
  const near = at?.lat != null && at.lon != null ? { lat: at.lat, lon: at.lon } : undefined;
  const found: { i: number; far?: number; rank: number }[] = [];
  next: for (let i = 0; i < a.plain.length; i++) {
    const name = a.plain[i];
    let named = 0, rank = 0;
    for (let k = 0; k < words.length; k++) {
      const p = name.indexOf(words[k]);
      if (p >= 0) {
        named++;
        if (p === 0 || !/[\p{L}\p{N}]/u.test(name[p - 1])) rank += 2;
      } else if (inTown[k]?.[a.town[i]]) rank += 1;
      else if (SAYS[words[k]] === KINDS[a.kind[i] % BIG]) rank += 1;
      else continue next;
    }
    if (!named) continue;
    if (kinds.includes(KINDS[a.kind[i] % BIG])) rank += 3;
    if (name === whole) rank += 3;
    else if (name.startsWith(whole)) rank += 1.5;
    if (a.kind[i] >= BIG) rank += 4;
    rank -= name.length / 30;
    let far: number | undefined;
    if (near) {
      far = metres(near.lat, near.lon, a.lat[i], a.lon[i]);
      rank += far < 1_000 ? 5 : far < 5_000 ? 3.5 : far < 25_000 ? 2 : far < 90_000 ? 1 : 0;
    }
    found.push({ i, far, rank });
  }
  found.sort((x, y) => y.rank - x.rank);
  return once(found.slice(0, most * 3).map((x) => spot(a, x.i, x.far))).slice(0, most);
}

export const asPlace = (s: Spot): Place => ({ lat: s.lat, lon: s.lon, name: s.town && !plain(s.name).includes(plain(s.town)) ? `${s.name}, ${s.town}` : s.name });

/** The mall a point is in, if it is in one. */
export const mallAt = (a: Atlas, lat: number, lon: number) => around(a, lat, lon, 150).find((s) => s.big);

/** Names a point after the mall it is in. Anywhere else keeps the name of the area. */
export async function exact(p: Place): Promise<Place> {
  if (p.lat == null || p.lon == null) return p;
  try {
    const mall = mallAt(await openAtlas(), p.lat, p.lon);
    return mall ? { ...asPlace(mall), lat: p.lat, lon: p.lon } : p;
  } catch {
    return p;
  }
}

/** The phone's map service often gives a house number as the name. The start of the address says more. */
export function readFound(found: Place[], term: string): Place[] {
  const seen = new Set<string>();
  return found.flatMap((p) => {
    const parts = (p.address ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const real = (s?: string) => !!s && /\p{L}{2}/u.test(s) && !/^\w{4,8}\+\w{2,}/.test(s);
    const name = real(p.name) ? p.name! : parts.find(real) ?? term;
    const key = plain(name) + '|' + p.lat?.toFixed(3) + '|' + p.lon?.toFixed(3);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ ...p, name }];
  });
}
