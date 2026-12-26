import type { Media } from './types';

/** What the phone could find out about a file. */
export interface RawMedia extends Media {
  exifDate?: string;
  videoDate?: string;
  videoLocation?: string;
  dateTaken?: number;
  modified?: number;
  captured?: number;
}

export type Source = 'camera' | 'photo' | 'name' | 'file';

const sane = (ms: number) => Number.isFinite(ms) && ms > Date.UTC(1990, 0, 1) && ms < Date.now() + 864e5;

const local = (y: string, mo: string, d: string, h = '12', mi = '00', s = '00') => {
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31 || +h > 23 || +mi > 59 || +s > 59) return NaN;
  return new Date(+y, +mo - 1, +d, +h, +mi, +s).getTime();
};

/** Camera time is wall-clock time: 4:25 pm in the photo stays 4:25 pm in the journal. */
export const fromExif = (v?: string) => {
  const m = v?.match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  return m ? local(m[1], m[2], m[3], m[4], m[5], m[6]) : NaN;
};

/** Videos store UTC, as 20261224T061234.000Z. */
export const fromVideo = (v?: string) => {
  const m = v?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : NaN;
};

/** WhatsApp and others strip the metadata but keep the date in the name. */
export const fromName = (name = ''): { at: number; timed: boolean } => {
  const m = name.match(/(?<!\d)((?:19|20)\d{2})[-_.]?(\d{2})[-_.]?(\d{2})(?:(?:[-_ T.]|\sat\s)*(\d{2})[-_.:]?(\d{2})[-_.:]?(\d{2}))?(?!\d)/);
  if (m) {
    const full = m[4] ? local(m[1], m[2], m[3], m[4], m[5], m[6]) : NaN;
    if (sane(full)) return { at: full, timed: true };
    const day = local(m[1], m[2], m[3]);
    if (sane(day)) return { at: day, timed: false };
  }
  const ms = name.match(/(?<!\d)(1\d{12})(?!\d)/);
  if (ms && sane(+ms[1])) return { at: +ms[1], timed: true };
  return { at: NaN, timed: false };
};

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

export function whenMade(m: RawMedia): { at: number; source: Source } | undefined {
  if (m.captured && sane(m.captured)) return { at: m.captured, source: 'camera' };
  for (const at of [fromExif(m.exifDate), fromVideo(m.videoDate)]) if (sane(at)) return { at, source: 'photo' };
  const named = fromName(m.name);
  if (sane(named.at)) {
    // The name gives the day only, so take the hour from the file when it agrees on the day.
    const hour = [m.dateTaken, m.modified].find((t) => t && sane(t) && sameDay(t, named.at));
    return { at: !named.timed && hour ? hour : named.at, source: 'name' };
  }
  for (const at of [m.dateTaken, m.modified]) if (at && sane(at)) return { at, source: 'file' };
  return undefined;
}

export function whereMade(m: RawMedia): { lat: number; lon: number } | undefined {
  let { lat, lon } = m;
  const v = m.videoLocation?.match(/^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/);
  if (lat == null && v) [lat, lon] = [+v[1], +v[2]];
  if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (!lat && !lon)) return undefined;
  return { lat, lon };
}

/** Keeps what the journal stores and drops the raw fields. */
export function tidy(m: RawMedia): Media {
  const made = whenMade(m);
  const { id, kind, file, thumb, view, w, h, duration, name, title, artist, size } = m;
  return JSON.parse(JSON.stringify({ id, kind, file, thumb, view, w, h, duration, name, title, artist, size, at: made?.at, ...whereMade(m) }));
}
