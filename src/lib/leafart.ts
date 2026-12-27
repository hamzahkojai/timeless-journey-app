import { artSvg, PATTERNS } from './art';
import { cover, DISPLAY, fit, loadPhoto, write } from './card';
import { choose, loadDeco, MINE, place, type Box, type Page } from './deco';
import { clock, MONTHS, shortDate, sky, weekday } from './dates';
import { firstName } from './firsts';
import { moves } from './gifs';
import { within } from './flight';
import { src } from './native';
import { MOODS } from './prompts';
import { loadSkin, paintSkin, skinOf } from './skins';
import { packUrl } from './stickers';
import { titleOf, useApp, visuals } from './store';
import type { Book, Deco, Entry, Media, Placed } from './types';

/** Draws the pages of the scrapbook. A page is 1000 wide, and things may stick out a little past its edge. */
export const OUT = 80, OVER = 60;
export type Side = 'left' | 'right';
export interface Size { /** The height of a page, when it is 1000 wide. */ h: number; /** Pixels across the page. */ px: number; /** Points of the drawing in one point of the screen. */ unit: number; /** Where the holes are, from 0 to 1 down the page. */ holes?: number[] }

type Ctx = CanvasRenderingContext2D;
type Img = HTMLImageElement;
const HAND = 'Caveat, cursive';
const INK = '#2b2a33', CLAY = '#b4553a';
const PAPERS = ['#f6ead0', '#f3b9bd', '#f4e08a', '#cfdcb8', '#e2c795', '#c3d6de', '#f2cdae', '#dccbe0'];
const TABS = ['#f0c763', '#d9534f', '#e8b48c', '#8fb08c', '#7fa3bd', '#f4e3bd'];
const TAPES = ['#e6cf86', '#e9a7a2', '#a9c3a0', '#a8c0d4', '#d9b98c'];

/** The same page always looks the same. */
export function dice(seed: string) {
  let a = 2166136261;
  for (const ch of seed) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(list: T[], n: number) => list[Math.floor(n * list.length)];

let grain: HTMLCanvasElement | undefined;
/** Fibres and specks, drawn once. */
function speckle() {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = grain.height = 400;
  const c = grain.getContext('2d')!, r = dice('paper');
  for (let i = 0; i < 1500; i++) {
    c.fillStyle = r() < 0.6 ? `rgba(90,60,30,${r() * 0.1})` : `rgba(255,255,255,${r() * 0.22})`;
    c.fillRect(r() * 400, r() * 400, 1 + r() * 2, 1 + r() * 1.5);
  }
  for (let i = 0; i < 60; i++) {
    const x = r() * 400, y = r() * 400;
    c.strokeStyle = `rgba(110,80,45,${0.04 + r() * 0.09})`;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + r() * 20 - 10, y + r() * 20 - 10, x + r() * 34 - 17, y + r() * 34 - 17);
    c.stroke();
  }
  return grain;
}

function shadow(c: Ctx, on = true, deep = 1) {
  // Shadows are measured in pixels, whatever the scale.
  const k = c.getTransform().a || 1, s = Math.max(0.3, Math.hypot(k, c.getTransform().b));
  c.shadowColor = on ? 'rgba(50,28,10,.42)' : 'transparent';
  c.shadowBlur = 20 * s * deep;
  c.shadowOffsetX = 5 * s * deep;
  c.shadowOffsetY = 9 * s * deep;
}

/** Runs `draw` with the origin at the middle of something, turned by `deg`. */
function at(c: Ctx, x: number, y: number, deg: number, draw: () => void) {
  c.save();
  c.translate(x, y);
  c.rotate((deg * Math.PI) / 180);
  draw();
  c.restore();
}

/** One line, as large as fits, and only then cut off. */
function line(c: Ctx, text: string, weight: number, face: string, [most, least]: [number, number], w: number) {
  let p = most;
  for (; p > least; p -= 3) { c.font = `${weight} ${p}px ${face}`; if (c.measureText(text).width <= w) break; }
  return fit(c, text, (q) => `${weight} ${q}px ${face}`, [p, p], w, p, 1);
}

/** A rectangle that was cut by hand. */
function snip(c: Ctx, x: number, y: number, w: number, h: number, r: () => number, rough = 5) {
  c.beginPath();
  const side = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 60));
    for (let i = 0; i < n; i++) c.lineTo(x0 + ((x1 - x0) * i) / n + (r() - 0.5) * rough, y0 + ((y1 - y0) * i) / n + (r() - 0.5) * rough);
  };
  side(x, y, x + w, y);
  side(x + w, y, x + w, y + h);
  side(x + w, y + h, x, y + h);
  side(x, y + h, x, y);
  c.closePath();
}

function scrap(c: Ctx, w: number, h: number, color: string, r: () => number, rough = 5) {
  shadow(c);
  c.fillStyle = color;
  snip(c, -w / 2, -h / 2, w, h, r, rough);
  c.fill();
  shadow(c, false);
}

function tape(c: Ctx, x: number, y: number, deg: number, r: () => number, w = 190) {
  const color = pick(TAPES, r());
  at(c, x, y, deg, () => {
    c.globalAlpha = 0.86;
    shadow(c, true, 0.3);
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i <= 6; i++) c.lineTo(-w / 2 + (i % 2) * 7, -27 + i * 9);
    for (let i = 6; i >= 0; i--) c.lineTo(w / 2 - (i % 2) * 7, -27 + i * 9);
    c.fill();
    shadow(c, false);
    c.fillStyle = 'rgba(255,255,255,.34)';
    for (let i = -w / 2 + 16; i < w / 2 - 12; i += 24) c.fillRect(i, -27, 9, 54);
  });
}

/** A piece of checked cloth, which hangs over the edge of the page. */
function cloth(c: Ctx, x: number, y: number, deg: number, w: number, h: number, color: string, r: () => number) {
  at(c, x, y, deg, () => {
    scrap(c, w, h, '#fbf6ea', r, 12);
    c.save();
    c.clip();
    c.fillStyle = color;
    c.globalAlpha = 0.42;
    for (let i = -w / 2; i < w / 2; i += 52) c.fillRect(i, -h, 26, h * 2);
    for (let i = -h / 2; i < h / 2; i += 52) c.fillRect(-w, i, w * 2, 26);
    c.restore();
  });
}

const shapeOf = (img: Img) => Math.min(1.5, Math.max(0.68, img.naturalWidth / img.naturalHeight));

/** A photo with a white border, as large as fits in the slot. Returns the size of the picture itself. */
function print(c: Ctx, img: Img, m: Media, x: number, y: number, w: number, h: number, deg: number, then?: (w: number, h: number) => void) {
  const edge = Math.min(w, h) * 0.045 + 8, foot = edge * 1.9;
  const a = shapeOf(img);
  const pw = Math.min(w - edge * 2, (h - edge - foot) * a), ph = pw / a;
  at(c, x, y, deg, () => {
    shadow(c, true, 1.3);
    c.fillStyle = '#fffdf6';
    c.fillRect(-pw / 2 - edge, -ph / 2 - edge, pw + edge * 2, ph + edge + foot);
    shadow(c, false);
    cover(c, img, -pw / 2, -ph / 2, pw, ph);
    const g = c.createLinearGradient(-pw / 2, -ph / 2, pw / 2, ph / 2);
    g.addColorStop(0, 'rgba(255,240,210,.2)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(60,20,0,.12)');
    c.fillStyle = g;
    c.fillRect(-pw / 2, -ph / 2, pw, ph);
    if (m.kind === 'video') {
      const q = Math.min(pw, ph) * 0.13;
      c.fillStyle = 'rgba(12,24,38,.6)';
      c.beginPath();
      c.arc(0, 0, q, 0, 7);
      c.fill();
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(-q * 0.3, -q * 0.48);
      c.lineTo(q * 0.55, 0);
      c.lineTo(-q * 0.3, q * 0.48);
      c.fill();
    }
    then?.(pw, ph);
  });
  return { w: pw + edge * 2, h: ph + edge + foot };
}

/** A picture from a website, if it comes soon and the site lets it be drawn. */
const fromWeb = (url: string) => within(loadPhoto(url, true), 1500) as Promise<Img | undefined>;

async function placed(c: Ctx, items: Placed[], w: number, h: number) {
  for (const p of items) {
    const size = w * 0.26;
    let img: Img | undefined;
    if (p.type === 'pack') img = await loadPhoto(packUrl(p.ref));
    if (p.type === 'photo' && p.media) img = await loadPhoto(src.thumb(p.media));
    if (p.web) img = await fromWeb(p.web.url);
    if (p.type === 'art') img = await loadPhoto('data:image/svg+xml,' + encodeURIComponent(artSvg(p.ref).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('width="100%"', 'width="300" height="300"')));
    at(c, p.x * w, p.y * h, p.r, () => {
      c.scale(p.s, p.s);
      shadow(c, true, 0.35);
      if (p.type === 'emoji') write(c, { lines: [p.ref], font: `${w * 0.2}px sans-serif`, step: w * 0.24, height: 0 }, 0, -w * 0.12, '#000', 'center');
      else if (p.type === 'text') {
        const b = fit(c, p.ref, (q) => `700 ${q}px ${DISPLAY}`, [w * 0.074, w * 0.074], w * 0.8, h, 1.15);
        write(c, b, 0, -b.height / 2, p.color ?? '#fff', 'center');
      } else if (img && p.type === 'photo' && p.shape !== 'cut') {
        const heart = p.shape === 'heart', disc = p.shape === 'circle';
        const shape = (k: number) => {
          c.beginPath();
          if (disc) c.arc(0, 0, (size / 2) * k, 0, 7);
          else if (heart) {
            const u = (size / 100) * k;
            c.moveTo(0, 44 * u);
            c.bezierCurveTo(-62 * u, 4 * u, -50 * u, -44 * u, -22 * u, -44 * u);
            c.bezierCurveTo(-8 * u, -44 * u, 0, -34 * u, 0, -24 * u);
            c.bezierCurveTo(0, -34 * u, 8 * u, -44 * u, 22 * u, -44 * u);
            c.bezierCurveTo(50 * u, -44 * u, 62 * u, 4 * u, 0, 44 * u);
          } else c.rect((-size / 2) * k, (-size / 2) * k, size * k, size * k * (k === 1 && p.shape !== 'stamp' ? 1.16 : 1));
        };
        c.fillStyle = '#fffdf7';
        shape(1);
        c.fill();
        shadow(c, false);
        shape(0.88);
        c.clip();
        cover(c, img, -size / 2, -size / 2, size, size);
      } else if (img) {
        const q = (size * img.naturalHeight) / img.naturalWidth;
        c.drawImage(img, -size / 2, -q / 2, size, q);
      }
    });
  }
  shadow(c, false);
}

function board(size: Size, side: Side) {
  const canvas = document.createElement('canvas');
  const k = size.px / 1000;
  canvas.width = Math.round((1000 + OUT) * k);
  canvas.height = Math.round((size.h + OVER * 2) * k);
  const c = canvas.getContext('2d')!;
  c.scale(canvas.width / (1000 + OUT), canvas.height / (size.h + OVER * 2));
  c.translate(side === 'left' ? OUT : 0, OVER);
  c.imageSmoothingQuality = 'high';
  return { canvas, c };
}

function paper(c: Ctx, h: number, color: string, side: Side, r: () => number, tab?: { n: number; text: string }) {
  if (tab) {
    // The tab belongs to the leaf, so both sides show it in the same place.
    const far = 330 + (tab.n % 4) * 165, x = side === 'left' ? 1000 - far : far;
    c.fillStyle = TABS[tab.n % TABS.length];
    c.beginPath();
    c.roundRect(x - 72, -50, 144, 90, 16);
    c.fill();
    write(c, { lines: [tab.text], font: `700 32px ${DISPLAY}`, step: 40, height: 40 }, x, -46, '#3a2a1a', 'center');
  }
  c.fillStyle = color;
  snip(c, 0, 0, 1000, h, r, 4);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = c.createPattern(speckle(), 'repeat')!;
  c.fillRect(0, 0, 1000, h);
  // Old paper darkens towards its edges.
  const g = c.createRadialGradient(500, h / 2, h * 0.28, 500, h / 2, h * 0.78);
  g.addColorStop(0, 'rgba(120,75,30,0)');
  g.addColorStop(1, 'rgba(120,75,30,.2)');
  c.fillStyle = g;
  c.fillRect(0, 0, 1000, h);
  c.restore();
}

export const HOLES = [0.09, 0.2, 0.42, 0.58, 0.8, 0.91];
function holes(c: Ctx, h: number, side: Side, spots = HOLES) {
  const x = side === 'left' ? 950 : 50;
  // Many holes are small ones.
  const r = spots.length > 12 ? 9 : 13;
  for (const v of spots) {
    c.fillStyle = 'rgba(255,255,255,.55)';
    c.beginPath();
    c.arc(x, v * h, r + 8, 0, 7);
    c.fill();
    c.fillStyle = '#3a2417';
    c.beginPath();
    c.arc(x, v * h, r, 0, 7);
    c.fill();
  }
}

type Art = Img | HTMLCanvasElement;
interface Bit { art: Art; shape: number; /** A card or a painting, which is a rectangle. */ flat: boolean }
const sizeOf = (a: Art) => ('naturalWidth' in a ? { w: a.naturalWidth, h: a.naturalHeight } : { w: a.width, h: a.height });

/** The stickers this page gets by itself. */
async function bitsFor(deco: Deco | undefined, side: Side, r: () => number): Promise<Bit[]> {
  const mine = useApp.getState().settings.myStickers;
  const refs = choose(deco, mine, side, r);
  const arts = await Promise.all(refs.map((x) => loadDeco(x, mine).catch(() => undefined)));
  return arts.flatMap((art, i) => { if (!art) return []; const s = sizeOf(art); return [{ art, shape: s.w / s.h, flat: refs[i].startsWith('met/') || refs[i].startsWith(MINE) }]; });
}
function stickOn(c: Ctx, b: Bit, x: number, y: number, w: number, deg: number, deep = 0.7) {
  const h = w / b.shape;
  at(c, x, y, deg, () => { shadow(c, true, deep); c.drawImage(b.art, -w / 2, -h / 2, w, h); shadow(c, false); });
}
/** What something covers once it is turned. */
function around(x: number, y: number, w: number, h: number, deg: number): Box {
  const a = Math.abs((deg * Math.PI) / 180), bw = w * Math.cos(a) + h * Math.sin(a), bh = w * Math.sin(a) + h * Math.cos(a);
  return { x: x - bw / 2, y: y - bh / 2, w: bw, h: bh };
}
/** Puts the stickers where nothing is, the first ones largest. */
function scatter(c: Ctx, page: Page, bits: Bit[], sizes: number[], r: () => number) {
  bits.forEach((b, i) => {
    const deg = (r() - 0.5) * 26;
    // The room is looked for with its turned size.
    const t = around(0, 0, b.shape, 1, deg), spot = place(page, t.w / t.h, sizes[Math.min(i, sizes.length - 1)], 120, r);
    if (!spot) return;
    stickOn(c, b, spot.x + spot.w / 2, spot.y + spot.h / 2, (spot.w / t.w) * b.shape, deg);
    page.stuck.push(spot);
  });
}

const load = async (m: Media) => (await loadPhoto(src.thumb(m))) ?? (m.kind === 'image' ? loadPhoto(src.full(m)) : undefined);
const colorOf = (e: Entry, side: Side) => PAPERS[Math.floor(dice(e.id + 'paper')() * PAPERS.length + (side === 'left' ? 0 : 1 + dice(e.id)() * 5)) % PAPERS.length];

/** Moving stickers that were left off a page, and the photo they belong on: its middle, its size and how it is turned. */
export interface Live { x: number; y: number; w: number; h: number; deg: number; items: Placed[] }

/** The left page: the photos, the day and the mood. With `live`, moving stickers are handed over and not drawn. */
async function leftPage(c: Ctx, e: Entry, size: Size, r: () => number, bits: Bit[], s: () => number, live?: (l: Live) => void) {
  const H = size.h, u = size.unit;
  const pics = visuals(e).slice(0, 3);
  const imgs = await Promise.all(pics.map(load));
  const shown = pics.map((m, i) => ({ m, img: imgs[i] })).filter((p): p is { m: Media; img: Img } => !!p.img);
  const foot = Math.min(H * 0.24, 86 * u * 0.72);
  const room = H - foot - 70, mid = 478;
  cloth(c, 130 + r() * 60, H - 40, -7 + r() * 8, 460, 230, pick(['#c8453f', '#4f7f9e', '#6f8f56', '#c88a2f'], r()), r);
  const page: Page = { room: { x: 14, y: 14, w: 896, h: H - 30 }, words: [], photos: [], stuck: [] };
  const drawn = live ? e.stickers.filter((p) => !moves(p)) : e.stickers;
  const stick = async (w: number, h: number) => { if (drawn.length) { c.save(); c.translate(-w / 2, -h / 2); await placed(c, drawn, w, h); c.restore(); } };

  // The largest photo carries the writer's own stickers.
  let main: { x: number; y: number; deg: number; w: number; h: number } | undefined;
  const put = (i: number, x: number, y: number, w: number, h: number, deg: number) => {
    const p = shown[i];
    const got = print(c, p.img, p.m, x, y, w, h, deg, (pw, ph) => { if (!i) main = { x, y, deg, w: pw, h: ph }; });
    page.photos.push(around(x, y, got.w, got.h, deg));
    tape(c, x + (r() - 0.5) * got.w * 0.4, y - got.h / 2 + 24, deg + (r() - 0.5) * 16, r);
  };
  const a = (r() < 0.5 ? -1 : 1) * (2 + r() * 3);
  if (shown.length === 1) put(0, mid, 50 + room / 2, 860, room, a);
  else if (shown.length === 2) {
    put(1, mid + 120, 50 + room * 0.76, 640, room * 0.5, -a);
    put(0, mid - 70, 50 + room * 0.29, 760, room * 0.56, a);
  } else if (shown.length === 3) {
    put(1, mid - 205, 50 + room * 0.8, 470, room * 0.42, -a);
    put(2, mid + 215, 50 + room * 0.78, 470, room * 0.42, a * 1.4);
    put(0, mid, 50 + room * 0.3, 860, room * 0.58, a);
  } else {
    // Without photos, the page shows the sky at that hour and a flower.
    const w = 720, h = Math.min(room * 0.74, 820);
    at(c, mid, 60 + room * 0.45, a, () => {
      scrap(c, w + 60, h + 60, '#fffdf6', r, 3);
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
      sky(e.at).forEach((s, i) => g.addColorStop(i / 2, s));
      c.fillStyle = g;
      c.fillRect(-w / 2, -h / 2, w, h);
      if (e.mood != null) write(c, { lines: [MOODS[e.mood].face], font: '250px sans-serif', step: 280, height: 0 }, 0, -140, '#000', 'center');
      main = { x: mid, y: 60 + room * 0.45, deg: a, w, h };
    });
    page.photos.push(around(mid, 60 + room * 0.45, w + 60, h + 60, a));
    tape(c, mid, 60 + room * 0.45 - h / 2 - 20, a + 3, r, 240);
  }
  if (main) {
    const m = main;
    c.save();
    c.translate(m.x, m.y);
    c.rotate((m.deg * Math.PI) / 180);
    await stick(m.w, m.h);
    c.restore();
    live?.({ ...m, items: e.stickers.filter(moves) });
  }

  const d = new Date(e.at);
  at(c, 420, H - foot / 2 - 26, -2 + r() * 4, () => {
    const w = 720, h = foot * 0.8;
    scrap(c, w, h, '#fbf3dd', r, 6);
    write(c, { lines: [String(d.getDate())], font: `800 ${h * 0.62}px ${DISPLAY}`, step: h, height: h }, -w / 2 + h * 0.5, -h / 2, CLAY, 'center');
    page.words.push(around(420, H - foot / 2 - 26, w - 40, h, 3));
    const left = -w / 2 + h * 1.02;
    const lines = [`${MONTHS[d.getMonth()]} ${d.getFullYear()}`, `${weekday(e.at)}, ${clock(e.at)}`];
    lines.forEach((l, i) => write(c, line(c, l, i ? 500 : 700, i ? HAND : DISPLAY, i ? [18 * u, 10 * u] : [13 * u, 7 * u], w / 2 - left - 30), left, i ? h * 0.04 : -h * 0.3, i ? '#6a5a48' : INK));
  });
  if (e.mood != null && shown.length) {
    at(c, 850, H - foot * 0.62, 10, () => write(c, { lines: [MOODS[e.mood!].face], font: `${foot * 0.52}px sans-serif`, step: foot * 0.6, height: 0 }, 0, -foot * 0.3, '#000', 'center'));
    page.words.push({ x: 850 - foot * 0.32, y: H - foot * 0.94, w: foot * 0.64, h: foot * 0.64 });
  } else if (bits.length) {
    // The corner beside the date is always free.
    const b = bits.shift()!, w = Math.min(215, foot * 0.95 * b.shape), x = 876, y = H - foot * 0.52, deg = -10 + s() * 24;
    stickOn(c, b, x, y, w, deg);
    page.stuck.push(around(x, y, w, w / b.shape, deg));
  }
  scatter(c, page, bits, [420, 350, 290, 250], s);
}

/** The right page: the words, and whatever else belongs to the day. */
async function rightPage(c: Ctx, e: Entry, size: Size, r: () => number, deco: Bit[], s: () => number) {
  const H = size.h, u = size.unit, L = 110, W = 830;
  const pics = visuals(e);
  const rest = (await Promise.all(pics.slice(3, 5).map(async (m) => ({ m, img: await load(m) })))).filter((p): p is { m: Media; img: Img } => !!p.img);
  const page: Page = { room: { x: 96, y: 16, w: 890, h: H - 34 }, words: [], photos: [], stuck: [] };
  const bits = [e.place?.name && `📍 ${e.place.name.split(',')[0]}`, e.songs[0] && `♪ ${e.songs[0].title}`, e.first && `${e.first.face} ${firstName(e.first)}`, e.tags.length > 0 && e.tags.slice(0, 3).map((t) => `#${t}`).join(' ')].filter((x): x is string => !!x).slice(0, 3);
  const row = 25 * u, base = H - 50 - bits.length * row;
  const title = titleOf(e), text = e.text.trim();
  const low = rest.length ? Math.min(H * 0.26, 420) : 0;

  let y = 70;
  if (title) {
    const b = fit(c, title, (p) => `500 ${p}px ${HAND}`, [27 * u, 17 * u], W, H * 0.26, 1);
    y = write(c, b, L, y, '#7b2f22') + 14;
    c.strokeStyle = 'rgba(180,85,58,.5)';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(L, y);
    c.bezierCurveTo(L + W * 0.3, y - 12, L + W * 0.6, y + 12, L + W * 0.86, y - 4);
    c.stroke();
    page.words.push({ x: L - 10, y: 50, w: W + 10, h: y - 30 });
    y += 44;
  }
  const room = base - low - y - 40;
  if (text) {
    const b = fit(c, text, (p) => `500 ${p}px ${HAND}`, [22 * u, 15.5 * u], W - 110, room - 110, 1.16);
    const h = Math.min(room, Math.max(b.height + 120, room * 0.5));
    page.words.push({ x: L, y: y - 10, w: W, h: h + 20 });
    at(c, L + W / 2, y + h / 2, (r() - 0.5) * 3, () => {
      scrap(c, W, h, '#fdf6e2', r, 9);
      c.fillStyle = 'rgba(96,130,160,.26)';
      for (let i = 1; -h / 2 + 62 + i * b.step < h / 2 - 20; i++) c.fillRect(-W / 2 + 26, -h / 2 + 60 + i * b.step - b.step * 0.1, W - 52, 3);
      write(c, b, -W / 2 + 55, -h / 2 + 60, INK);
    });
    tape(c, L + W * 0.5, y + 4, -3 + r() * 6, r, 230);
  } else if (deco.length && room > 260) {
    // Without words, one sticker is the picture of the page.
    const b = deco.shift()!, x = L + W * 0.47, y0 = y + room * (0.46 + s() * 0.05), deg = (s() - 0.5) * 9;
    const q = Math.min(room * 0.74, 900, (W * 0.74) / b.shape, sizeOf(b.art).h * 3), w = q * b.shape;
    if (!b.flat) at(c, x + (s() - 0.5) * 40, y0, -deg * 0.8 + 3, () => {
      // Something cut out lies on a sheet of its own.
      const sw = Math.min(W * 0.86, Math.max(w * 0.86, q * 0.6)), sh = Math.min(room * 0.88, Math.max(q * 0.86, sw * 0.8));
      scrap(c, sw, sh, pick(['#fdf6e2', '#f7ead2', '#eef1e4', '#f8e6e1'], s()), s, 9);
      const lines = s();
      c.fillStyle = lines < 0.75 ? 'rgba(120,130,150,.2)' : 'transparent';
      for (let i = -sw / 2 + 40; i < sw / 2 - 12; i += 40) if (lines < 0.4) c.fillRect(i, -sh / 2 + 12, 2, sh - 24);
      for (let i = -sh / 2 + 40; i < sh / 2 - 12; i += 40) c.fillRect(-sw / 2 + 12, i, sw - 24, 2);
      page.stuck.push(around(x, y0, sw * 0.8, sh * 0.8, 0));
      tape(c, 0, -sh / 2 + 6, 3, s, 220);
    });
    stickOn(c, b, x, y0, w, deg, 1.1);
    page.stuck.push(around(x, y0, w * 0.86, q * 0.86, deg));
    if (b.flat) tape(c, x, y0 - q / 2 + 10, 4, s, 220);
  }
  rest.forEach((p, i) => {
    const x = rest.length > 1 ? L + W * (0.25 + i * 0.5) : L + W / 2, deg = i ? 4 : -4;
    const got = print(c, p.img, p.m, x, base - low / 2, rest.length > 1 ? 410 : 620, low + 40, deg);
    page.photos.push(around(x, base - low / 2, got.w, got.h, deg));
  });
  if (pics.length > 5) at(c, 880, base - low + 10, 8, () => { scrap(c, 150, 90, '#d9534f', r, 4); write(c, { lines: [`+${pics.length - 5}`], font: `800 48px ${DISPLAY}`, step: 90, height: 0 }, 0, -45, '#fff', 'center'); });
  bits.forEach((t, i) => {
    const b = line(c, t, 500, HAND, [17 * u, 13 * u], W - 60);
    c.font = b.font;
    const w = Math.min(W, c.measureText(b.lines[0]).width + 60);
    page.words.push({ x: L + (i % 2) * 40, y: base + row * i, w, h: row });
    at(c, L + w / 2 + (i % 2) * 40, base + row * (i + 0.5), i % 2 ? 1.5 : -1.5, () => {
      scrap(c, w, row * 0.86, ['#f7dfa0', '#d3e2ea', '#ecc9c2'][i], r, 4);
      write(c, b, -w / 2 + 30, -b.height / 2, INK);
    });
  });
  scatter(c, page, deco, [480, 420, 360, 310, 270, 240], s);
}

/** One side of a leaf. Without an entry it is a clean sheet. */
export async function drawPage(e: Entry | undefined, side: Side, size: Size, n: number, deco?: Deco, live?: (l: Live) => void): Promise<HTMLCanvasElement> {
  const { canvas, c } = board(size, side);
  const r = dice((e?.id ?? 'blank' + n) + side);
  paper(c, size.h, e ? colorOf(e, side) : PAPERS[0], side, r, e && n > 0 ? { n, text: shortDate(e.at) } : undefined);
  if (e) {
    // Stickers have dice of their own, so asking for others leaves the rest of the page as it was.
    const s = dice(`${e.id}${side}${e.deco ?? 0}`);
    const bits = await bitsFor(deco, side, s);
    await (side === 'left' ? leftPage(c, e, size, r, bits, s, live) : rightPage(c, e, size, r, bits, s));
  }
  holes(c, size.h, side, size.holes);
  return canvas;
}

/** The front of the book: its colour, pattern, photo and stickers. */
export async function drawCover(book: Pick<Book, 'name' | 'cover'>, size: Size): Promise<HTMLCanvasElement> {
  const { canvas, c } = board(size, 'right');
  const v = book.cover, x = 0, y = -36, w = 1050, h = size.h + 72;
  c.beginPath();
  c.roundRect(x, y, w, h, [14, 46, 46, 14]);
  c.clip();
  const skin = skinOf(v.style);
  if (skin) {
    await loadSkin(skin, v.photo);
    c.translate(x, y);
    c.save();
    c.scale(w / 1000, w / 1000);
    paintSkin(c, skin, book, (h * 1000) / w, true);
    c.restore();
    await placed(c, v.items, w, h);
    return canvas;
  }
  c.fillStyle = v.color;
  c.fillRect(x, y, w, h);
  c.fillStyle = c.createPattern(speckle(), 'repeat')!;
  c.fillRect(x, y, w, h);
  if (v.photo) {
    const img = (await loadPhoto(src.full(v.photo))) ?? (await loadPhoto(src.thumb(v.photo)));
    if (img) cover(c, img, x, y, w, h, { x: 0.5, y: 0.5 });
  } else {
    const svg = PATTERNS[v.pattern]?.svg;
    const img = svg && (await loadPhoto('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="740" height="1000" viewBox="0 0 148 200">${svg}</svg>`)));
    if (img) cover(c, img, x, y, w, h, { x: 0.5, y: 0.5 });
  }
  c.save();
  c.translate(x, y);
  await placed(c, v.items, w, h);
  c.restore();
  if (!v.items.some((i) => i.type === 'text')) {
    const b = fit(c, book.name, (p) => `700 ${p}px ${DISPLAY}`, [112, 70], w * 0.78, h * 0.4, 1.15);
    c.shadowColor = 'rgba(0,0,0,.65)';
    c.shadowBlur = 14;
    write(c, b, w * 0.14, y + h * 0.92 - b.height, '#fff');
    shadow(c, false);
  }
  const g = c.createLinearGradient(0, 0, w, 0);
  ([[0, 'rgba(0,0,0,.4)'], [0.035, 'rgba(255,255,255,.2)'], [0.08, 'rgba(0,0,0,.28)'], [0.12, 'rgba(0,0,0,0)'], [0.85, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,.14)']] as const).forEach(([p, s]) => g.addColorStop(p, s));
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  c.strokeStyle = 'rgba(255,240,210,.35)';
  c.lineWidth = 5;
  c.setLineDash([22, 14]);
  c.beginPath();
  c.roundRect(118, y + 28, w - 146, h - 56, 26);
  c.stroke();
  return canvas;
}
