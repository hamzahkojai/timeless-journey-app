import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/** Stands in for the browser's player: `src` loads at once, and a file that can't be jumped in always goes to 0. */
class Player {
  static last: Player;
  url = '';
  at = 0;
  duration = NaN;
  readyState = 0;
  paused = true;
  ended = false;
  onloadedmetadata = () => {};
  ontimeupdate = () => {};
  onended = () => {};
  onpause = () => {};
  constructor() { Player.last = this; }
  get src() { return this.url; }
  set src(u: string) { this.url = u; this.at = 0; this.duration = 200; this.readyState = 1; this.onloadedmetadata(); }
  get currentTime() { return this.at; }
  set currentTime(t: number) { this.at = this.url.startsWith('blob:') || this.url.startsWith('https://far') ? t : 0; }
  removeAttribute() { this.url = ''; }
  load() { this.readyState = 0; this.duration = NaN; this.paused = true; }
  async play() { this.paused = false; }
  pause() { if (!this.paused) { this.paused = true; queueMicrotask(() => this.onpause()); } }
}
const SONG = 'https://localhost/_capacitor_file_/media/a.mp3', OTHER = 'https://localhost/_capacitor_file_/media/b.mp3';
const rest = () => new Promise((r) => setTimeout(r, 5));
let sound: typeof import('../src/lib/sound');

beforeEach(async () => {
  vi.resetModules();
  let n = 0;
  vi.stubGlobal('Audio', Player);
  vi.stubGlobal('location', { origin: 'https://localhost', href: 'https://localhost/' });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('sound')));
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++n}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  sound = await import('../src/lib/sound');
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test('a song on the phone starts at the part that was picked', async () => {
  sound.play(SONG, 90);
  await rest();
  expect(Player.last.at).toBe(90);
  expect(Player.last.paused).toBe(false);
  expect(sound.useSound.getState()).toMatchObject({ on: true, wait: false });
});

test('a pause goes on from there, and leaving the page starts at the part again', async () => {
  sound.play(SONG, 90);
  await rest();
  Player.last.at = 120;
  sound.toggle(SONG, 90);
  await rest();
  expect(sound.useSound.getState().on).toBe(false);
  sound.toggle(SONG, 90);
  await rest();
  expect(Player.last.at).toBe(120);
  sound.silence(SONG);
  sound.play(SONG, 90);
  await rest();
  expect(Player.last.at).toBe(90);
  expect(sound.useSound.getState().on).toBe(true);
});

test('another part, or another song, takes over at once', async () => {
  sound.play(SONG, 90);
  await rest();
  sound.play(SONG, 30);
  await rest();
  expect(Player.last.at).toBe(30);
  sound.play(SONG, 30);
  sound.play(OTHER, 50);
  await rest();
  expect(Player.last.at).toBe(50);
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  expect(sound.useSound.getState()).toMatchObject({ url: OTHER, on: true, wait: false });
});

test('stopped while it was still being read, it stays silent', async () => {
  sound.play(SONG, 90);
  sound.silence();
  await rest();
  expect(Player.last.paused).toBe(true);
  sound.play(SONG, 90);
  await rest();
  expect(Player.last.at).toBe(90);
  expect(Player.last.paused).toBe(false);
});

test('a finished song waits at its part, and one that repeats plays from there', async () => {
  sound.play(SONG, 90);
  await rest();
  Player.last.at = 200;
  Player.last.paused = true;
  Player.last.onended();
  expect(Player.last.at).toBe(90);
  expect(sound.useSound.getState().on).toBe(false);
  sound.play(SONG, 90, true);
  await rest();
  Player.last.at = 200;
  Player.last.paused = true;
  Player.last.onended();
  expect(Player.last.at).toBe(90);
  expect(Player.last.paused).toBe(false);
});

test('a preview from the internet is not downloaded first', async () => {
  sound.play('https://far.example/p.m4a');
  await rest();
  expect(fetch).not.toHaveBeenCalled();
  expect(Player.last.src).toBe('https://far.example/p.m4a');
});
