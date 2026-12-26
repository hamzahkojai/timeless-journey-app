import logo from '../assets/icon.webp';
import { cover, DISPLAY, fit, GOLD, loadPhoto, SERIF, write } from './card';
import { clock, length, MONTHS, monthKey, weekday } from './dates';
import { firstName } from './firsts';
import { amount, t } from './lang';
import { native, src } from './native';
import { deflate, PAGE, Pdf, type Leaf } from './pdf';
import { loadSkin, paintSkin, skinOf } from './skins';
import { titleOf, visuals } from './store';
import type { Book, Cover, Entry, Media } from './types';

/** Lays a journal out as an A5 book. Everything is measured in tenths of a millimetre. */
export const W = 1480, H = 2100;
const SIDE = 130, TOP = 190, FOOT = H - 190, INNER = W - SIDE * 2, GAP = 16;
const INK = '#1a2c40', CLAY = '#b4553a', GREY = '#5d6b7d', NAVY = '#13233a';
/** 300 points to the inch, what a print shop asks for. */
const DOTS = 1748 / W;

type Ctx = CanvasRenderingContext2D;
type Block = ReturnType<typeof fit>;
type Op =
  | { t: 'text'; b: Block; x: number; y: number; color: string; align?: CanvasTextAlign }
  | { t: 'line'; x: number; y: number; w: number; color: string }
  | { t: 'frame'; x: number; y: number; w: number; h: number; color: string }
  | { t: 'play'; x: number; y: number; text: string }
  | { t: 'logo'; x: number; y: number; size: number }
  | { t: 'pic'; m: Media; x: number; y: number; w: number; h: number; shade?: number };
export interface Sheet { ops: Op[]; paint?: string; month?: string; /** The page is the book's ready-made cover. */ skin?: boolean }
export interface Wanted { photos: boolean; place: boolean; songs: boolean }
export interface Box { m: Media; x: number; y: number; w: number; h: number }

const body = (p: number) => `450 ${p}px ${SERIF}`;
const strong = (p: number) => `800 ${p}px ${DISPLAY}`;
const small = (p: number) => `600 ${p}px ${DISPLAY}`;
const shape = (m: Media) => Math.min(2.4, Math.max(0.5, m.w && m.h ? m.w / m.h : 1));

/** How small a photo on its own may get to stay on the page. */
const least = (h: number) => Math.min(h, Math.max(600, h * 0.6));

/** Sets photos in rows of even height that fill the width. y starts from 0. */
export function rowsOf(pics: Media[], width = INNER): Box[][] {
  if (pics.length === 1) {
    const h = Math.min(1000, width / shape(pics[0])), w = h * shape(pics[0]);
    return [[{ m: pics[0], x: (width - w) / 2, y: 0, w, h }]];
  }
  const rows: Media[][] = [];
  let row: Media[] = [];
  const total = (r: Media[]) => r.reduce((n, m) => n + shape(m), 0);
  for (const m of pics) {
    row.push(m);
    if (total(row) * 470 >= width - GAP * (row.length - 1)) { rows.push(row); row = []; }
  }
  if (row.length) rows.push(row);
  let y = 0;
  return rows.map((r) => {
    const room = width - GAP * (r.length - 1);
    const h = Math.min(780, room / total(r));
    let x = (room - h * total(r)) / 2;
    const out = r.map((m) => { const b = { m, x, y, w: h * shape(m), h }; x += b.w + GAP; return b; });
    y += h + GAP;
    return out;
  });
}

/** Every page of the book, before anything is drawn. `entries` come oldest first. */
export function layOut(c: Ctx, book: { name: string; color: string; photo?: Media; cover?: Cover }, writer: string, entries: Entry[], want: Wanted): Sheet[] {
  const set = (text: string, font: (p: number) => string, size: number, lead = 1.3, w = INNER) => fit(c, text, font, [size, size], w, 1e9, lead);
  const months = [...new Set(entries.map((e) => monthKey(e.at)))];
  const listed = months.length > 2 ? Math.ceil(months.length / 24) : 0;
  const pages: Sheet[] = [];
  const starts: Record<string, number> = {};
  let sheet: Sheet = { ops: [] };
  let y = FOOT;
  let month = '';
  const turn = () => { pages.push((sheet = { ops: [], month })); y = TOP; };
  const need = (h: number) => { if (y + h > FOOT) turn(); };
  const put = (b: Block, color: string, after: number) => {
    if (!b.height) return;
    // Long words run on to the next page, but the last line of a paragraph never goes there alone.
    for (let i = 0; i < b.lines.length; ) {
      const left = b.lines.length - i;
      if (y === TOP && i && !b.lines[i]) { i++; continue; }
      let n = Math.min(left, Math.floor((FOOT - y + 1) / b.step));
      if (n > 2 && n < left && b.lines[i + n - 1] && b.lines[i + n] && !b.lines[i + n + 1]) n--;
      if (n < Math.min(2, left)) { turn(); continue; }
      sheet.ops.push({ t: 'text', b: { ...b, lines: b.lines.slice(i, i + n), height: n * b.step }, x: SIDE, y, color });
      y += n * b.step;
      i += n;
    }
    y += after;
  };
  const best = (list: Entry[]) => {
    if (!want.photos) return undefined;
    const pics = [...list.filter((e) => e.fav), ...list].flatMap(visuals);
    return pics.find((m) => m.kind === 'image') ?? pics.find((m) => m.thumb);
  };
  const label = (key: string) => `${MONTHS[+key.slice(5) - 1]} ${key.slice(0, 4)}`;

  for (const e of entries) {
    const key = monthKey(e.at);
    if (key !== month) {
      month = key;
      if (months.length > 1) {
        const mine = entries.filter((x) => monthKey(x.at) === key), m = best(mine);
        starts[key] = pages.length;
        const ops: Op[] = m ? [{ t: 'pic', m, x: 0, y: 0, w: W, h: H, shade: 0.42 }] : [];
        ops.push({ t: 'text', b: set(MONTHS[+key.slice(5) - 1], strong, 170, 1.2, W - 120), x: W / 2, y: H / 2 - 170, color: GOLD, align: 'center' });
        ops.push({ t: 'text', b: set(key.slice(0, 4), small, 72), x: W / 2, y: H / 2 + 50, color: '#fff', align: 'center' });
        ops.push({ t: 'text', b: set(amount(mine.length, 'entri', 'entry', 'entries'), small, 34), x: W / 2, y: H / 2 + 170, color: '#ffffffd0', align: 'center' });
        pages.push({ ops, paint: NAVY });
      }
      y = FOOT;
    }
    const d = new Date(e.at);
    const pics = want.photos ? visuals(e) : [];
    const rows = pics.length ? rowsOf(pics) : [];
    const title = set(titleOf(e) ?? '', strong, 54, 1.2);
    const place = want.place ? set(e.place?.name || e.place?.address || '', small, 27) : undefined;
    const text = set(e.text, body, 37, 1.5);
    const first = rows.length ? (rows[0].length > 1 ? rows[0][0].h : least(rows[0][0].h)) : Math.min(3, text.lines.length) * text.step;
    const whole = 130 + (place?.height ?? 0) + title.height + 60 + first;
    if (y > TOP && y < FOOT) {
      y += 60;
      // Nothing divides two entries that are on different pages.
      if (y + 60 + whole <= FOOT) sheet.ops.push({ t: 'line', x: W / 2 - 60, y, w: 120, color: '#d9c9a8' });
      y += 60;
    }
    need(whole);
    const day = set(String(d.getDate()), strong, 104, 1);
    c.font = day.font;
    const right = SIDE + c.measureText(day.lines[0]).width + 24;
    sheet.ops.push({ t: 'text', b: day, x: SIDE - 4, y, color: CLAY });
    sheet.ops.push({ t: 'text', b: set(label(key), (p) => `700 ${p}px ${DISPLAY}`, 33), x: right, y: y + 10, color: INK });
    sheet.ops.push({ t: 'text', b: set(`${weekday(e.at)}, ${clock(e.at)}`, small, 28), x: right, y: y + 53, color: GREY });
    y += 126;
    if (place) put(place, GREY, 14);
    if (e.first) put(set(`${e.first.face} ${t('Kali pertama', 'First time')}${titleOf(e) !== firstName(e.first) ? `: ${firstName(e.first)}` : ''}`, small, 29), CLAY, 12);
    put(title, INK, 16);
    if (e.title?.trim() && e.prompt) put(set(e.prompt, (p) => `italic 450 ${p}px ${SERIF}`, 36, 1.35), GREY, 14);
    if (rows.length) y += 10;
    for (const r of rows) {
      let { h } = r[0], k = 1;
      // One tall photo shrinks a little rather than leave half a page empty.
      if (y + h > FOOT && r.length === 1 && FOOT - y >= least(h)) { k = (FOOT - y) / h; h *= k; }
      need(h);
      for (const b of r) {
        const w = b.w * k, x = SIDE + b.x + (b.w - w) / 2;
        sheet.ops.push({ t: 'pic', m: b.m, x, y, w, h });
        if (b.m.kind === 'video') sheet.ops.push({ t: 'play', x: x + 22, y: y + h - 70, text: length(b.m.duration) });
      }
      y += h + GAP;
    }
    if (rows.length) y += 22;
    put(text, INK, 24);
    if (want.songs) {
      for (const s of e.songs) put(set(`♪ ${s.title}${s.artist ? `, ${s.artist}` : ''}`, small, 28), CLAY, 8);
      for (const m of e.media) if (m.kind === 'audio') put(set(t(`Rakaman suara, ${length(m.duration)}`, `Voice note, ${length(m.duration)}`), small, 28), GREY, 8);
    }
    for (const l of e.links) put(set(l.title ? `${l.title}: ${l.url}` : l.url, small, 25), GREY, 8);
    if (e.tags.length) put(set(e.tags.map((t) => `#${t}`).join('  '), small, 27), GREY, 8);
  }

  // The cover, and a list of months when there are enough to get lost in.
  const span = months.length > 1 ? t(`${label(months[0])} hingga ${label(months[months.length - 1])}`, `${label(months[0])} to ${label(months[months.length - 1])}`) : label(months[0]);
  const front: Op[] = [{ t: 'frame', x: 60, y: 60, w: W - 120, h: H - 120, color: GOLD }];
  const face = book.photo ?? best(entries);
  const name = set(book.name, strong, book.name.length > 40 ? 78 : 112, 1.14, W - 320);
  const tall = Math.min(1080, H - 640 - name.height);
  let at = Math.max(180, (H - tall - name.height - 90 - 84 - (writer ? 110 : 0)) / 2);
  if (face) { front.push({ t: 'pic', m: face, x: 180, y: at, w: W - 360, h: tall }); at += tall + 90; } else at = (H - name.height) / 2 - 120;
  const light = pale(book.color), ink = light ? INK : '#fff', soft = light ? '#1a2c40cc' : '#ffffffd0';
  front.push({ t: 'text', b: name, x: W / 2, y: at, color: ink, align: 'center' });
  at += name.height + 34;
  front.push({ t: 'text', b: set(span, small, 38, 1.3, W - 320), x: W / 2, y: at, color: light ? CLAY : GOLD, align: 'center' });
  if (writer) front.push({ t: 'text', b: set(writer, body, 50, 1.3, W - 320), x: W / 2, y: at + 80, color: soft, align: 'center' });
  const index = Array.from({ length: listed }, (_, i): Sheet => {
    const ops: Op[] = i ? [] : [{ t: 'text', b: set(t('Kandungan', 'Contents'), strong, 66), x: SIDE, y: 170, color: INK }];
    months.slice(i * 24, i * 24 + 24).forEach((k, n) => {
      const at = 310 + n * 66;
      ops.push({ t: 'text', b: set(label(k), small, 34), x: SIDE, y: at, color: INK });
      ops.push({ t: 'text', b: set(String(starts[k] + listed + 2), small, 34), x: W - SIDE, y: at, color: CLAY, align: 'right' });
      ops.push({ t: 'line', x: SIDE, y: at + 55, w: INNER, color: '#ece3d0' });
    });
    return { ops };
  });
  const photos = want.photos ? entries.flatMap(visuals).length : 0;
  const back: Op[] = [
    { t: 'logo', x: W / 2 - 110, y: H / 2 - 260, size: 220 },
    { t: 'text', b: set('Timeless Journey', (p) => `500 ${p}px ${SERIF}`, 58), x: W / 2, y: H / 2, color: '#fff', align: 'center' },
    { t: 'text', b: set([amount(entries.length, 'entri', 'entry', 'entries'), photos && amount(photos, 'gambar dan video', 'photo or video', 'photos and videos')].filter(Boolean).join(', '), small, 32), x: W / 2, y: H / 2 + 100, color: GOLD, align: 'center' },
  ];
  const first: Sheet = skinOf(book.cover?.style) ? { ops: [], paint: book.color, skin: true } : { ops: front, paint: book.color };
  return [first, ...index, ...pages, { ops: back, paint: NAVY }];
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
const pale = (hex: string) => { const [r, g, b] = rgb(hex); return 0.3 * r + 0.59 * g + 0.11 * b > 0.62; };

function drawInk(c: Ctx, s: Sheet, n: number, mark: HTMLImageElement | undefined, said: Leaf['said']) {
  const k = PAGE.w / W;
  const text = (o: Extract<Op, { t: 'text' }>) => {
    write(c, o.b, o.x, o.y, o.color, o.align);
    o.b.lines.forEach((l, i) => {
      const w = c.measureText(l).width;
      const x = o.x - (o.align === 'center' ? w / 2 : o.align === 'right' ? w : 0);
      said.push({ text: l, x: x * k, y: (o.y + o.b.step * (i + 0.5) + o.b.step * 0.25) * k, size: o.b.step * 0.72 * k, w: w * k });
    });
  };
  for (const o of s.ops) {
    if (o.t === 'text') text(o);
    else if (o.t === 'line') { c.fillStyle = o.color; c.fillRect(o.x, o.y, o.w, 3); }
    else if (o.t === 'frame') { c.strokeStyle = o.color; c.lineWidth = 5; c.strokeRect(o.x, o.y, o.w, o.h); }
    else if (o.t === 'logo' && mark) {
      c.save();
      c.beginPath();
      c.roundRect(o.x, o.y, o.size, o.size, o.size * 0.22);
      c.clip();
      c.drawImage(mark, o.x, o.y, o.size, o.size);
      c.restore();
    }
    else if (o.t === 'play') {
      c.font = small(27);
      c.fillStyle = 'rgba(10,18,30,.72)';
      c.beginPath();
      c.roundRect(o.x, o.y, c.measureText(o.text).width + 74, 48, 24);
      c.fill();
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(o.x + 22, o.y + 13);
      c.lineTo(o.x + 42, o.y + 24);
      c.lineTo(o.x + 22, o.y + 35);
      c.fill();
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(o.text, o.x + 52, o.y + 25);
    }
  }
  if (s.month) {
    const line = (t: string, y: number) => text({ t: 'text', b: { lines: [t], font: small(24), step: 32, height: 32 }, x: W / 2, y, color: '#8b95a3', align: 'center' });
    line(`${MONTHS[+s.month.slice(5) - 1]} ${s.month.slice(0, 4)}`, 90);
    line(String(n), H - 122);
  }
}

const jpeg = (canvas: HTMLCanvasElement) => new Promise<Uint8Array>((done, no) => canvas.toBlob((b) => (b ? void b.arrayBuffer().then((x) => done(new Uint8Array(x)), no) : no(new Error(t('Gambar tak dapat disediakan.', 'The picture couldn\'t be prepared.')))), 'image/jpeg', 0.86));
const base64 = (parts: Uint8Array[]) => new Promise<string>((done, no) => {
  const r = new FileReader();
  r.onload = () => done(String(r.result).split(',')[1] ?? '');
  r.onerror = () => no(r.error);
  r.readAsDataURL(new Blob(parts as BlobPart[]));
});

export interface Made { path: string; pages: number; size: number; looks: string[] }

/** Draws the pages and writes them to a file, one at a time. `tell` hears how far along it is, from 0 to 1. */
export async function makeBook(book: Pick<Book, 'name'> & { color: string; photo?: Media; cover?: Cover }, writer: string, entries: Entry[], want: Wanted, tell: (part: number) => void, stopped: () => boolean): Promise<Made | undefined> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * DOTS);
  canvas.height = Math.round(H * DOTS);
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  const sheets = layOut(c, book, writer, entries, want);
  const mark = await loadPhoto(logo);
  let waiting: Uint8Array[] = [], held = 0, path = '';
  const flush = async (end = false) => {
    const data = await base64(waiting);
    waiting = [];
    held = 0;
    path = (await native.bookPart({ name: book.name, data, first: !path, end })).path || path;
  };
  const pdf = new Pdf(async (b) => {
    waiting.push(b);
    held += b.length;
    if (held > 1.5e6) await flush();
  });
  const looks: string[] = [];
  const k = PAGE.w / W;
  try {
    await pdf.start();
    for (const [i, s] of sheets.entries()) {
      if (stopped()) return undefined;
      const leaf: Leaf = { photos: [], said: [], paint: s.paint ? rgb(s.paint) : undefined };
      const look = i < 30 ? document.createElement('canvas') : undefined;
      const l = look?.getContext('2d');
      if (look && l) {
        look.width = 444;
        look.height = 630;
        l.scale(444 / W, 444 / W);
        l.fillStyle = s.paint ?? '#fff';
        l.fillRect(0, 0, W, H);
      }
      const skin = s.skin ? skinOf(book.cover?.style) : undefined;
      if (skin) {
        await loadSkin(skin, book.cover!.photo);
        const pic = document.createElement('canvas'), x = pic.getContext('2d')!, tall = (H * 1000) / W;
        pic.width = canvas.width;
        pic.height = canvas.height;
        x.scale(canvas.width / 1000, canvas.width / 1000);
        paintSkin(x, skin, { name: book.name, cover: { ...book.cover!, items: [] } }, tall);
        leaf.photos.push({ data: await jpeg(pic), px: pic.width, py: pic.height, x: 0, y: 0, w: PAGE.w, h: PAGE.h });
        leaf.said.push({ text: book.name, x: 60, y: PAGE.h / 2, size: 24, w: PAGE.w - 120 });
        l?.drawImage(pic, 0, 0, W, H);
      }
      for (const o of s.ops) {
        if (o.t !== 'pic') continue;
        const img = await loadPhoto(o.m.kind === 'video' ? src.thumb(o.m) : src.full(o.m)) ?? await loadPhoto(src.thumb(o.m));
        // No sharper than the photo itself, or the file grows for nothing.
        const sharp = Math.min(DOTS, img ? Math.max(img.naturalWidth / o.w, img.naturalHeight / o.h) : 0.1);
        const pic = document.createElement('canvas');
        pic.width = Math.max(1, Math.round(o.w * sharp));
        pic.height = Math.max(1, Math.round(o.h * sharp));
        const x = pic.getContext('2d')!;
        x.fillStyle = '#e8e2d4';
        x.fillRect(0, 0, pic.width, pic.height);
        x.imageSmoothingQuality = 'high';
        if (img) cover(x, img, 0, 0, pic.width, pic.height);
        if (o.shade) { x.fillStyle = `rgba(10,18,30,${o.shade})`; x.fillRect(0, 0, pic.width, pic.height); }
        leaf.photos.push({ data: await jpeg(pic), px: pic.width, py: pic.height, x: o.x * k, y: o.y * k, w: o.w * k, h: o.h * k });
        l?.drawImage(pic, o.x, o.y, o.w, o.h);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.scale(DOTS, DOTS);
      drawInk(c, s, i + 1, mark, leaf.said);
      const { data } = c.getImageData(0, 0, canvas.width, canvas.height);
      const color = new Uint8Array((data.length / 4) * 3), alpha = new Uint8Array(data.length / 4);
      for (let a = 0, p = 0, q = 0; a < alpha.length; a++, p += 4, q += 3) {
        if (!(alpha[a] = data[p + 3])) continue;
        color[q] = data[p];
        color[q + 1] = data[p + 1];
        color[q + 2] = data[p + 2];
      }
      leaf.ink = { rgb: await deflate(color), alpha: await deflate(alpha), px: canvas.width, py: canvas.height };
      await pdf.page(leaf);
      if (look && l) {
        l.imageSmoothingQuality = 'high';
        l.drawImage(canvas, 0, 0, W, H);
        looks.push(look.toDataURL('image/jpeg', 0.8));
      }
      tell((i + 1) / sheets.length);
    }
    const size = await pdf.end(book.name);
    await flush(true);
    return { path, pages: sheets.length, size, looks };
  } finally {
    void native.bookEnd();
  }
}
