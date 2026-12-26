import { create } from 'zustand';
import { t } from './lang';
import { fail } from './store';

/** One thing plays at a time, so every card and the big player share this. */
const player = new Audio();
export const useSound = create<{ url: string; on: boolean; wait: boolean; at: number; left: number }>(() => ({ url: '', on: false, wait: false, at: 0, left: 0 }));
const { setState: set, getState: get } = useSound;

/** Where the song that is loaded begins. */
let first = 0;
player.onloadedmetadata = () => { if (first && first < player.duration) player.currentTime = first; };
player.ontimeupdate = () => set({ at: player.duration ? player.currentTime / player.duration : 0, left: player.duration ? player.duration - player.currentTime : 0 });
player.onended = () => {
  set({ on: false, at: 0 });
  if (first) player.currentTime = first;
};
player.onpause = () => set({ on: false, wait: false });

/** Goes on from where it stopped. A song that was not playing begins at `start`, in seconds. */
export function play(url: string, start = 0) {
  if (get().url === url && start !== first && player.readyState) player.currentTime = start;
  first = start;
  if (get().url !== url) {
    player.src = url;
    set({ url, at: 0, left: 0 });
  }
  set({ on: true, wait: true });
  player.play().then(() => get().url === url && set({ wait: false })).catch((e) => {
    // Stopping or changing songs while one loads also lands here, and is no fault.
    if (get().url !== url || e?.name === 'AbortError') return;
    set({ on: false, wait: false });
    fail(t('Lagu ni tak dapat dimainkan. Semak internet dan cuba lagi.', 'This song can\'t be played. Check your internet and try again.'));
  });
}
/** Stops the sound, or only `url` when one is given. */
export function silence(url?: string) {
  if (url !== undefined && get().url !== url) return;
  player.pause();
  set({ on: false, wait: false });
}
export const toggle = (url: string, start = 0) => (get().on && get().url === url ? silence() : play(url, start));
export function seek(at: number) {
  if (!player.duration) return;
  player.currentTime = at * player.duration;
  set({ at });
}
