import logo from '../assets/icon.webp';
import { backdrop, cover, date, DISPLAY, fit, GOLD, loadPhoto, SERIF, WIDTH, write } from './card';
import { MONTHS, monthKey } from './dates';
import { amount, t } from './lang';
import { native, src } from './native';
import { heading, live, visuals } from './store';
import type { Entry, Media, Song } from './types';

/** One moment of the monthly film: a photo or clip, or an entry that is only words. */
export interface Shot {
  key: string;
  e: Entry;
  m?: Media;
}
const H = 1920;
export const MOST = 24;
const PHOTO = 2600, CLIP = 4000, WORDS = 3800, EDGE = 2600;

export const monthName = (key: string) => `${MONTHS[+key.slice(5) - 1]} ${key.slice(0, 4)}`;

/** Everything of a month that could be in its film, oldest first. */
export function shotsOf(entries: Record<string, Entry>, month: string): Shot[] {
  return live(entries).filter((e) => monthKey(e.at) === month).sort((a, b) => a.at - b.at).flatMap((e): Shot[] => {
    const pics = visuals(e).filter((m) => m.thumb);
    if (pics.length) return pics.map((m) => ({ key: m.id, e, m }));
    return e.text.trim().length > 0 && e.text.length <= 220 ? [{ key: e.id, e }] : [];
  });
}

/** Takes one from each entry before a second from any, so one busy day doesn't fill the film. */
export function choose(shots: Shot[], most = MOST): string[] {
  const by = new Map<string, Shot[]>();
  for (const s of shots) by.set(s.e.id, [...(by.get(s.e.id) ?? []), s]);
  let groups = [...by.values()];
  if (groups.length > most) groups = Array.from({ length: most }, (_, i) => groups[Math.floor((i * groups.length) / most)]);
  const out: string[] = [];
  for (let turn = 0; out.length < most && groups.some((g) => g[turn]); turn++) for (const g of groups) if (g[turn] && out.length < most) out.push(g[turn].key);
  return out;
}

const long = (s: Shot) => (!s.m ? WORDS : s.m.kind === 'video' ? Math.min(CLIP, Math.max(1000, s.m.duration ?? CLIP)) : PHOTO);
export const lengthOf = (shots: Shot[]) => EDGE * 2 + shots.reduce((n, s) => n + long(s), 0);

function page() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = H;
  return { canvas, c: canvas.getContext('2d')! };
}
type Ctx = CanvasRenderingContext2D;
const look = (photos: HTMLImageElement[], time: number) => ({ photos, time });

/** The photo as large as it goes without losing its sides, on a soft wash of itself. */
function place(c: Ctx, img: HTMLImageElement, hole: boolean) {
  const tall = img.naturalHeight / img.naturalWidth;
  if (!hole && tall > 1.3) return cover(c, img, 0, 0, WIDTH, H);
  backdrop(c, look([img], 0), H, 0.25);
  const h = Math.min(H, WIDTH * tall), w = h / tall;
  const x = (WIDTH - w) / 2, y = (H - h) / 2;
  // The clip itself shows through the opening.
  if (hole) c.clearRect(x, y, w, h);
  else c.drawImage(img, x, y, w, h);
}

/** The date, and the words of the entry on the first of its scenes. */
function caption(c: Ctx, e: Entry, words: boolean) {
  const title = fit(c, words ? heading(e) : '', (p) => `700 ${p}px ${DISPLAY}`, [54, 40], WIDTH - 160, 190, 1.2);
  let y = H - 270 - 118 - (title.height ? title.height + 22 : 0);
  const g = c.createLinearGradient(0, y - 260, 0, H);
  g.addColorStop(0, 'rgba(8,14,24,0)');
  g.addColorStop(0.5, 'rgba(8,14,24,.6)');
  g.addColorStop(1, 'rgba(8,14,24,.8)');
  c.fillStyle = g;
  c.fillRect(0, y - 260, WIDTH, H - y + 260);
  date(c, e.at, 80, y, GOLD, '#fff', '#ffffffcc');
  y += 118 + 22;
  write(c, title, 80, y, '#fff');
}

function centre(c: Ctx, text: string, font: string, color: string, y: number) {
  c.font = font;
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, WIDTH / 2, y, WIDTH - 120);
}

function opening(c: Ctx, month: string, photo: HTMLImageElement | undefined, time: number) {
  backdrop(c, look(photo ? [photo] : [], time), H, 0.42);
  centre(c, t('Rekap', 'Recap'), `500 72px ${SERIF}`, '#ffffffe0', H / 2 - 150);
  centre(c, MONTHS[+month.slice(5) - 1], `800 168px ${DISPLAY}`, GOLD, H / 2);
  centre(c, month.slice(0, 4), `700 76px ${DISPLAY}`, '#fff', H / 2 + 150);
}

async function ending(c: Ctx, entries: Entry[], photo: HTMLImageElement | undefined) {
  backdrop(c, look(photo ? [photo] : [], entries[0].at), H, 0.55);
  const pics = entries.flatMap(visuals);
  const films = pics.filter((m) => m.kind === 'video').length;
  const lines = ([[entries.length, 'entri', 'entry', 'entries'], [pics.length - films, 'gambar', 'photo'], [films, 'video', 'video'], [new Set(entries.map((e) => e.place?.name).filter(Boolean)).size, 'tempat', 'place']] as [number, string, string, string?][]).filter(([n]) => n);
  let y = H / 2 - lines.length * 85 - 60;
  for (const [n, ms, one, many] of lines) {
    centre(c, amount(n, ms, one, many), `800 92px ${DISPLAY}`, ms === 'entri' ? GOLD : '#fff', y);
    y += 150;
  }
  const mark = await loadPhoto(logo);
  if (mark) c.drawImage(mark, WIDTH / 2 - 75, y + 60, 150, 150);
  centre(c, 'Timeless Journey', `500 44px ${SERIF}`, '#ffffffd0', y + 262);
}

function saying(c: Ctx, e: Entry) {
  backdrop(c, look([], e.at), H, 0.25);
  const text = fit(c, e.text, (p) => `500 ${p}px ${SERIF}`, [84, 48], WIDTH - 200, 900, 1.28);
  write(c, text, WIDTH / 2, (H - text.height) / 2 - 90, '#fff', 'center');
  caption(c, { ...e, title: undefined, prompt: undefined, first: undefined, text: '' }, false);
}

/** Draws every scene, hands them over, and waits for the finished film. `tell` hears how far along it is, from 0 to 1. */
export async function makeFilm(month: string, shots: Shot[], all: Entry[], song: Song | undefined, tell: (part: number) => void, stopped: () => boolean) {
  const scenes: { still?: string; clip?: string; over?: string; ms: number }[] = [];
  let first = true;
  const send = async (name: string, canvas: HTMLCanvasElement) => {
    const url = canvas.toDataURL(name.endsWith('png') ? 'image/png' : 'image/jpeg', 0.9);
    await native.filmPart({ name, data: url.slice(url.indexOf(',') + 1), first });
    first = false;
    return name;
  };
  const photoOf = (s?: Shot) => (s?.m ? loadPhoto(s.m.kind === 'video' ? src.thumb(s.m) : src.full(s.m)) : Promise.resolve(undefined));
  const front = page();
  opening(front.c, month, await photoOf(shots.find((s) => s.m)), shots[0].e.at);
  scenes.push({ still: await send('open.jpg', front.canvas), ms: EDGE });
  const met = new Set<string>();
  for (const [i, s] of shots.entries()) {
    if (stopped()) return undefined;
    const { canvas, c } = page();
    if (!s.m) {
      saying(c, s.e);
      scenes.push({ still: await send(`s${i}.jpg`, canvas), ms: long(s) });
    } else {
      const img = await photoOf(s);
      if (!img) continue;
      const over = page();
      if (s.m.kind === 'video') place(over.c, img, true);
      else place(c, img, false);
      caption(over.c, s.e, !met.has(s.e.id));
      met.add(s.e.id);
      const top = await send(`o${i}.png`, over.canvas);
      scenes.push(s.m.kind === 'video' ? { clip: s.m.file, over: top, ms: long(s) } : { still: await send(`s${i}.jpg`, canvas), over: top, ms: long(s) });
    }
    tell((0.25 * (i + 1)) / shots.length);
  }
  const back = page();
  await ending(back.c, all, await photoOf(shots.findLast((s) => s.m)));
  scenes.push({ still: await send('end.jpg', back.canvas), ms: EDGE });
  if (stopped()) return undefined;
  return (await native.makeFilm({ scenes, song: song?.media?.file, songFrom: song?.start })).path;
}
