import type { Entry, Song } from './types';

/** One record on the shelf: a song, and every entry it was put in, newest first. */
export interface Disc {
  key: string;
  song: Song;
  entries: Entry[];
}

const plain = (s = '') => s.toLowerCase().replace(/\s+/g, ' ').trim();
/** The same song picked twice from the phone is two files, so it is known by its name. Without a singer, its length helps. */
const keyOf = (s: Song) => `${plain(s.title)}|${plain(s.artist) || (s.media?.duration ?? '')}`;
const sounds = (s: Song) => !!(s.media || s.preview);

/** Every song in `entries`, which come newest first. */
export function discs(entries: Entry[]): Disc[] {
  const found = new Map<string, Disc>();
  for (const e of entries) {
    for (const song of e.songs) {
      const key = keyOf(song);
      const d = found.get(key);
      if (!d) found.set(key, { key, song, entries: [e] });
      else {
        if (!d.entries.includes(e)) d.entries.push(e);
        // One that can be heard is worth more than one that can't.
        if (!sounds(d.song) && sounds(song)) d.song = song;
      }
    }
  }
  return [...found.values()];
}
