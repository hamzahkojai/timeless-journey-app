import { DAYS, MONTHS, sky } from './dates';

/** Draws an entry as one picture, to send to people or put in a story. */
export type CardStyle = 'photo' | 'polaroid' | 'paper' | 'collage' | 'words';
export type CardSize = 'post' | 'story' | 'square';
export const HEIGHTS: Record<CardSize, number> = { post: 1350, story: 1920, square: 1080 };
export const WIDTH = 1080;

export interface Card {
  style: CardStyle;
  size: CardSize;
  photos: HTMLImageElement[];
  /** Which part of the first photo to keep when it is cropped, from 0 to 1. */
  focus: { x: number; y: number };
  title: string;
  text: string;
  at?: number;
  /** For the colour of the sky at that hour. */
  time: number;
  place?: string;
  song?: string;
}

type Ctx = CanvasRenderingContext2D;
export const DISPLAY = "'Montserrat Variable', sans-serif";
export const SERIF = "'Newsreader Variable', serif";
const HAND = "Caveat, cursive";
export const GOLD = '#f2c979';
const PAPER = '#fbf3e4', INK = '#1a2c40', CLAY = '#b4553a', GREY = '#5d6b7d';

/** Breaks text into lines that fit. A word longer than a line is cut. */
export function wrap(text: string, max: number, width: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      if (width(line ? `${line} ${word}` : word) <= max) {
        line = line ? `${line} ${word}` : word;
        continue;
      }
      if (line) out.push(line);
      while (width(word) > max) {
        const all = [...word];
        let n = all.length - 1;
        while (n > 1 && width(all.slice(0, n).join('')) > max) n--;
        out.push(all.slice(0, n).join(''));
        word = all.slice(n).join('');
      }
      line = word;
    }
    out.push(line);
  }
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
}

export interface Block { lines: string[]; font: string; step: number; height: number }

/** The largest size at which the text fits, or the smallest with the end cut off. */
export function fit(c: Ctx, text: string, font: (px: number) => string, sizes: [number, number], w: number, h: number, lead = 1.3): Block {
  if (!text.trim()) return { lines: [], font: font(sizes[1]), step: 0, height: 0 };
  for (let px = sizes[0]; ; px = Math.max(sizes[1], px - 4)) {
    c.font = font(px);
    const step = px * lead;
    const lines = wrap(text.trim(), w, (s) => c.measureText(s).width);
    const room = Math.max(1, Math.floor(h / step));
    if (lines.length <= room || px <= sizes[1]) {
      if (lines.length > room) {
        lines.length = room;
        let last = lines[room - 1];
        while (last && c.measureText(`${last}…`).width > w) last = [...last].slice(0, -1).join('');
        lines[room - 1] = `${last.replace(/[\s,.;:]+$/, '')}…`;
      }
      return { lines, font: font(px), step, height: lines.length * step };
    }
  }
}

export function write(c: Ctx, b: Block, x: number, y: number, color: string, align: CanvasTextAlign = 'left') {
  c.font = b.font;
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  b.lines.forEach((l, i) => c.fillText(l, x, y + b.step * (i + 0.5)));
  return y + b.height;
}

export function cover(c: Ctx, img: HTMLImageElement, x: number, y: number, w: number, h: number, f = { x: 0.5, y: 0.4 }) {
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / k, sh = h / k;
  c.drawImage(img, (img.naturalWidth - sw) * f.x, (img.naturalHeight - sh) * f.y, sw, sh, x, y, w, h);
}

function round(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** The photo as a soft wash behind everything, or the sky at that hour when there is none. */
export function backdrop(c: Ctx, d: Pick<Card, 'photos' | 'time'>, h: number, shade: number) {
  const img = d.photos[0];
  if (img) {
    // Blurred small and drawn large: the same look for a fraction of the work.
    const s = document.createElement('canvas');
    s.width = 108;
    s.height = Math.round(h / 10);
    const x = s.getContext('2d')!;
    x.filter = 'blur(6px) saturate(1.3)';
    cover(x, img, -14, -14, s.width + 28, s.height + 28);
    c.imageSmoothingQuality = 'high';
    c.drawImage(s, 0, 0, WIDTH, h);
  } else {
    const g = c.createLinearGradient(0, 0, WIDTH * 0.3, h);
    sky(d.time).forEach((color, i, all) => g.addColorStop(i / (all.length - 1), color));
    c.fillStyle = g;
    c.fillRect(0, 0, WIDTH, h);
  }
  c.fillStyle = `rgba(10, 18, 30, ${shade})`;
  c.fillRect(0, 0, WIDTH, h);
}

/** The day in large figures with the month beside it. Gives back the height it takes. */
const DATE = 118;
export function date(c: Ctx, at: number, x: number, y: number, strong: string, ink: string, soft: string) {
  const d = new Date(at);
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.font = `800 118px ${DISPLAY}`;
  c.fillStyle = strong;
  const day = String(d.getDate());
  c.fillText(day, x - 4, y + 90);
  const w = c.measureText(day).width + 24;
  c.font = `700 36px ${DISPLAY}`;
  c.fillStyle = ink;
  c.fillText(`${MONTHS[d.getMonth()]} ${d.getFullYear()}`, x + w, y + 40);
  c.font = `500 32px ${DISPLAY}`;
  c.fillStyle = soft;
  c.fillText(DAYS[d.getDay()], x + w, y + 86);
}

const under = (d: Card) => [d.place, d.song && `♪ ${d.song}`].filter(Boolean).join('   ');
const shortDate = (at: number) => { const d = new Date(at); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

function photo(c: Ctx, d: Card, h: number) {
  const pad = 76, w = WIDTH - pad * 2;
  if (d.photos[0]) cover(c, d.photos[0], 0, 0, WIDTH, h, d.focus);
  else backdrop(c, d, h, 0);
  const title = fit(c, d.title, (p) => `800 ${p}px ${DISPLAY}`, [72, 46], w, 260, 1.14);
  const text = fit(c, d.text, (p) => `500 ${p}px ${SERIF}`, [46, 38], w, 260, 1.34);
  const foot = fit(c, under(d), (p) => `600 ${p}px ${DISPLAY}`, [30, 30], w, 40);
  const parts = [d.at ? DATE : 0, title.height, text.height, foot.height].filter(Boolean);
  const all = parts.reduce((a, b) => a + b, 0) + 24 * Math.max(0, parts.length - 1);
  // A story has buttons of its own along the bottom edge.
  let y = h - (d.size === 'story' ? 250 : pad) - all;
  if (all > 0) {
    const g = c.createLinearGradient(0, y - 300, 0, h);
    g.addColorStop(0, 'rgba(8,14,24,0)');
    g.addColorStop(Math.min(0.9, 340 / (h - y + 300)), 'rgba(8,14,24,.62)');
    g.addColorStop(1, 'rgba(8,14,24,.88)');
    c.fillStyle = g;
    c.fillRect(0, y - 300, WIDTH, h - y + 300);
  }
  if (d.at) { date(c, d.at, pad, y, GOLD, '#fff', '#ffffffcc'); y += DATE + 24; }
  if (title.height) y = write(c, title, pad, y, '#fff') + 24;
  if (text.height) y = write(c, text, pad, y, '#fffffff0') + 24;
  write(c, foot, pad, y, '#ffffffcc');
}

function polaroid(c: Ctx, d: Card, h: number) {
  backdrop(c, d, h, 0.28);
  const w = d.size === 'square' ? 720 : 860, edge = 44, inner = w - edge * 2;
  // There is only room for a line or two by hand, so the title speaks for the story when there is one.
  const words = d.title.trim() ? d.title : d.text;
  const text = fit(c, words, (p) => `500 ${p}px ${HAND}`, [92, 52], inner, d.size === 'square' ? 130 : 240, 1.08);
  const note = [d.at && shortDate(d.at), under(d)].filter(Boolean).join('   ');
  const foot = fit(c, note, (p) => `500 ${p}px ${HAND}`, [44, 36], inner, 48, 1.1);
  const below = Math.max(110, (text.height ? text.height + 26 : 0) + (foot.height ? foot.height + 18 : 0) + 34);
  const tall = Math.min(d.size === 'story' ? 1060 : inner * 1.12, h - 170 - edge - below);
  const all = edge + tall + below;
  c.save();
  c.translate(WIDTH / 2, h / 2);
  c.rotate(-0.045);
  c.translate(-w / 2, -all / 2);
  c.shadowColor = 'rgba(0,0,0,.5)';
  c.shadowBlur = 70;
  c.shadowOffsetY = 34;
  c.fillStyle = '#fdfaf3';
  round(c, 0, 0, w, all, 10);
  c.fill();
  c.shadowColor = 'transparent';
  if (d.photos[0]) cover(c, d.photos[0], edge, edge, inner, tall, d.focus);
  let y = edge + tall + 26;
  if (text.height) y = write(c, text, w / 2, y, '#26303c', 'center') + 18;
  write(c, foot, w / 2, y, '#8a7f6c', 'center');
  // A strip of tape holds it up.
  c.translate(w / 2, 2);
  c.rotate(0.03);
  c.fillStyle = 'rgba(242, 214, 150, .82)';
  c.fillRect(-120, -34, 240, 68);
  c.restore();
}

function paper(c: Ctx, d: Card, h: number) {
  c.fillStyle = PAPER;
  c.fillRect(0, 0, WIDTH, h);
  const pad = 84, w = WIDTH - pad * 2;
  let y = d.size === 'story' ? 220 : pad;
  if (d.photos[0]) {
    const tall = h * (d.size === 'square' ? 0.44 : 0.52);
    cover(c, d.photos[0], 0, 0, WIDTH, tall, d.focus);
    y = tall + 54;
  }
  if (d.at) { date(c, d.at, pad, y, CLAY, INK, GREY); y += DATE + 26; }
  const end = h - (d.size === 'story' ? 210 : 70);
  const foot = fit(c, under(d), (p) => `600 ${p}px ${DISPLAY}`, [30, 30], w, 40);
  const title = fit(c, d.title, (p) => `800 ${p}px ${DISPLAY}`, [64, 42], w, d.text ? 230 : end - y, 1.16);
  if (title.height) y = write(c, title, pad, y, INK) + 22;
  const text = fit(c, d.text, (p) => `450 ${p}px ${SERIF}`, [d.photos[0] ? 48 : 62, 36], w, end - y - (foot.height ? foot.height + 24 : 0), 1.42);
  if (text.height && end - y > 60) write(c, text, pad, y, INK);
  write(c, foot, pad, end - foot.height + 10, GREY);
  // The fold of the book along the left.
  const g = c.createLinearGradient(0, 0, 46, 0);
  g.addColorStop(0, 'rgba(60,40,20,.26)');
  g.addColorStop(1, 'rgba(60,40,20,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 46, h);
}

/** Where each photo goes, as shares of the room there is. */
const GRIDS: [number, number, number, number][][] = [
  [[0, 0, 1, 1]],
  [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]],
  [[0, 0, 1, 0.58], [0, 0.58, 0.5, 0.42], [0.5, 0.58, 0.5, 0.42]],
  [[0, 0, 0.56, 0.5], [0.56, 0, 0.44, 0.5], [0, 0.5, 0.44, 0.5], [0.44, 0.5, 0.56, 0.5]],
];

function collage(c: Ctx, d: Card, h: number) {
  c.fillStyle = PAPER;
  c.fillRect(0, 0, WIDTH, h);
  const pad = 44, gap = 16, w = WIDTH - pad * 2, inset = 20;
  const top = d.size === 'story' ? 190 : pad;
  const title = fit(c, d.title || d.text, (p) => (d.title ? `800 ${p}px ${DISPLAY}` : `500 ${p}px ${SERIF}`), [56, 40], w - inset * 2, d.size === 'square' ? 60 : 150, 1.18);
  const note = [d.at && shortDate(d.at), under(d)].filter(Boolean).join('   ');
  const foot = fit(c, note, (p) => `600 ${p}px ${DISPLAY}`, [30, 30], w - inset * 2, 40);
  const words = title.height + foot.height + (title.height && foot.height ? 12 : 0);
  const bottom = d.size === 'story' ? 220 : words ? 52 : pad;
  const room = h - top - bottom - (words ? words + 34 : 0);
  const n = Math.min(4, d.photos.length);
  const grid = GRIDS[n - 1] ?? [];
  grid.forEach(([gx, gy, gw, gh], i) => {
    const x = pad + gx * (w + gap), y = top + gy * (room + gap);
    const pw = gw * (w + gap) - gap, ph = gh * (room + gap) - gap;
    c.save();
    round(c, x, y, pw, ph, 26);
    c.clip();
    cover(c, d.photos[i], x, y, pw, ph, i ? undefined : d.focus);
    c.restore();
  });
  let y = top + room + 34;
  if (title.height) y = write(c, title, pad + inset, y, INK) + 12;
  write(c, foot, pad + inset, y, CLAY);
}

function words(c: Ctx, d: Card, h: number) {
  backdrop(c, d, h, d.photos[0] ? 0.52 : 0.22);
  const pad = 110, w = WIDTH - pad * 2;
  const said = d.text.trim() || d.title;
  const head = d.text.trim() ? fit(c, d.title, (p) => `700 ${p}px ${DISPLAY}`, [42, 34], w, 110, 1.24) : fit(c, '', () => '', [1, 1], 1, 1);
  const note = [d.at && shortDate(d.at), under(d)].filter(Boolean).join('   ');
  const foot = fit(c, note, (p) => `600 ${p}px ${DISPLAY}`, [30, 30], w, 40);
  const edge = d.size === 'story' ? 300 : 130;
  const text = fit(c, said, (p) => `500 ${p}px ${SERIF}`, [96, 42], w, h - edge * 2 - 130 - head.height - foot.height, 1.26);
  const all = 110 + (head.height ? head.height + 30 : 0) + text.height + (foot.height ? foot.height + 44 : 0);
  let y = (h - all) / 2;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = `700 220px ${SERIF}`;
  c.fillStyle = GOLD;
  c.fillText('“', WIDTH / 2, y + 160);
  y += 110;
  if (head.height) y = write(c, head, WIDTH / 2, y, GOLD, 'center') + 30;
  y = write(c, text, WIDTH / 2, y, '#fff', 'center') + 44;
  write(c, foot, WIDTH / 2, y, '#ffffffd0', 'center');
}

const DRAW = { photo, polaroid, paper, collage, words };

export function drawCard(canvas: HTMLCanvasElement, d: Card) {
  const h = HEIGHTS[d.size];
  // Setting the size also wipes what was there.
  canvas.width = WIDTH;
  canvas.height = h;
  DRAW[d.style](canvas.getContext('2d')!, d, h);
}

/** A canvas doesn't wait for fonts by itself. */
export const cardFonts = () => Promise.all([`800 60px ${DISPLAY}`, `500 60px ${SERIF}`, `500 60px ${HAND}`].map((f) => document.fonts.load(f))).catch(() => []);

export async function loadPhoto(url: string, elsewhere = false): Promise<HTMLImageElement | undefined> {
  const img = new Image();
  // Without the other site's consent, a canvas with its picture could not be read any more.
  if (elsewhere) img.crossOrigin = 'anonymous';
  img.src = url;
  return img.decode().then(() => img, () => undefined);
}
