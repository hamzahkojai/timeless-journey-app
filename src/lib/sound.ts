import { create } from 'zustand';
import { t } from './lang';
import { fail } from './store';

/** One thing plays at a time, so every card and the big player share this. */
const player = new Audio();
export const useSound = create<{ url: string; on: boolean; wait: boolean; at: number; left: number }>(() => ({ url: '', on: false, wait: false, at: 0, left: 0 }));
const { setState: set, getState: get } = useSound;

/** Where the song that is loaded begins, and whether it plays over and over. */
let first = 0;
let round = false;
/** The page was left, so the next play begins at `first` again instead of going on. */
let left = false;
const toFirst = () => { player.currentTime = first < player.duration ? first : 0; };
player.onloadedmetadata = () => { if (first) toFirst(); };
player.ontimeupdate = () => set({ at: player.duration ? player.currentTime / player.duration : 0, left: player.duration ? player.duration - player.currentTime : 0 });
player.onended = () => {
  if (first || round) toFirst();
  if (round) return void player.play().catch(() => {});
  set({ on: false, at: 0 });
};
// A pause that comes in late, after the next song was asked for, says nothing about that one.
player.onpause = () => { if (!get().wait && !player.ended) set({ on: false }); };

/** The whole of the song that is loaded, when it lives on this phone. */
let held = '';
/**
 * Android hands the page its own files without a promise that it can jump to the middle of one, and then a song starts
 * from the beginning whatever was picked. Held whole, it can always jump. A song from the internet can already.
 */
async function hold(url: string) {
  if (new URL(url, location.href).origin !== location.origin || url.startsWith('blob:')) return url;
  try {
    const r = await fetch(url);
    if (!r.ok) return url;
    return URL.createObjectURL(await r.blob());
  } catch {
    return url;
  }
}
async function load(url: string) {
  player.removeAttribute('src');
  player.load();
  const from = await hold(url);
  // Another song was picked while this one was being read.
  if (get().url !== url) {
    if (from !== url) URL.revokeObjectURL(from);
    return false;
  }
  if (held) URL.revokeObjectURL(held);
  held = from === url ? '' : from;
  player.src = from;
  return true;
}
let loading: Promise<boolean> | undefined;

/** Goes on from where it was paused. A song that is new, or whose page was left, begins at `start`, in seconds. */
export function play(url: string, start = 0, again = false) {
  const same = get().url === url;
  const jump = same && (left || start !== first);
  first = start;
  round = again;
  left = false;
  if (!same) {
    set({ url, at: 0, left: 0 });
    loading = load(url);
  } else if (jump && player.readyState) toFirst();
  set({ on: true, wait: true });
  void (async () => {
    try {
      // Stopped, or changed for another, while it was being read.
      if (!(await loading) || get().url !== url || !get().on) return;
      await player.play();
      if (get().url === url) set({ wait: false });
    } catch (e) {
      // Stopping or changing songs while one loads also lands here, and is no fault.
      if (get().url !== url || (e as Error)?.name === 'AbortError') return;
      // Without an address it is read afresh the next time.
      set({ url: '', on: false, wait: false });
      if (!again) fail(t('Lagu ni tak dapat dimainkan. Semak internet dan cuba lagi.', 'This song can\'t be played. Check your internet and try again.'));
    }
  })();
}
function pause() {
  player.pause();
  set({ on: false, wait: false });
}
/** Stops the sound for good, or only `url` when one is given. Played again, it begins where it was set to begin. */
export function silence(url?: string) {
  if (url !== undefined && get().url !== url) return;
  pause();
  left = true;
  set({ at: 0, left: 0 });
}
export const toggle = (url: string, start = 0) => (get().on && get().url === url ? pause() : play(url, start));
export function seek(at: number) {
  if (!player.duration) return;
  player.currentTime = at * player.duration;
  set({ at });
}
