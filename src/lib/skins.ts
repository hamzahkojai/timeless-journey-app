import { DISPLAY, loadPhoto, SERIF } from './card';
import { t } from './lang';
import { src } from './native';
import { hasMats, isPale, loadMats, Pen, shade, write, type Ctx, type Mat, type Metal } from './skinkit';
import type { Book, Cover, Media } from './types';

/** Ready-made covers. Each is drawn here with the book's own name, in any colour, and can carry one photo. */

/** What a cover has to show. The name is empty when the writer put their own words on the cover. */
export interface Face { name: string; photo?: HTMLImageElement; color: string }
type Look = Face & { H: number; p: Pen; c: Ctx; /** Where the holes of the binder are, from the top. */ holes: number[]; /** On the 3D book, whose rings are real. */ deep: boolean };
/** How the pages are held: where the holes are, from 0 to 1 down the page, and what goes through them. */
export interface Bind { holes: number[]; tone: [number, number, number]; thick: number; /** The rings also show while the book is closed. */ out?: boolean }
export interface Skin { name: string; color: string; mats: Mat[]; fonts: string[]; bind: Bind; paint: (l: Look) => void }

const OSWALD = 'Oswald, sans-serif', STENCIL = "'Stardos Stencil', serif", CINZEL = 'Cinzel, serif', ORBITRON = 'Orbitron, sans-serif', RIGHTEOUS = 'Righteous, sans-serif', HAND = 'Caveat, cursive';
const face = (weight: number | string, family: string) => (px: number) => `${weight} ${px}px ${family}`;
const spread = (n: number, from: number, to: number) => Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));
const many = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i); };
const TAU = Math.PI * 2;

const STEEL: Bind['tone'] = [0.86, 0.83, 0.78], BLACK: Bind['tone'] = [0.2, 0.2, 0.22], BRASS: Bind['tone'] = [0.9, 0.72, 0.4], CORD: Bind['tone'] = [0.86, 0.74, 0.56];
const four = (tone: Bind['tone'], thick = 0.0085): Bind => ({ holes: [0.12, 0.373, 0.627, 0.88], tone, thick });

// ---------- Small drawings, around their own middle ----------

const around = (c: Ctx, x: number, y: number, draw: () => void, deg = 0, k = 1) => { c.save(); c.translate(x, y); c.rotate((deg * Math.PI) / 180); c.scale(k, k); draw(); c.restore(); };
const line = (c: Ctx, pts: number[], close = false) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); if (close) c.closePath(); };
const ring = (c: Ctx, r: number) => { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); };

/** A compass needle over a star of eight points. */
function star(c: Ctx, r: number) {
  many(8, (i) => {
    const a = (i * TAU) / 8, long = i % 2 ? r * 0.56 : r, side = r * (i % 2 ? 0.13 : 0.17);
    c.beginPath();
    c.moveTo(Math.sin(a) * long, -Math.cos(a) * long);
    c.lineTo(Math.sin(a + 0.785) * side, -Math.cos(a + 0.785) * side);
    c.lineTo(0, 0);
    c.closePath();
    c.fill();
    c.lineWidth = r * 0.022;
    line(c, [Math.sin(a) * long, -Math.cos(a) * long, Math.sin(a - 0.785) * side, -Math.cos(a - 0.785) * side, 0, 0], true);
    c.stroke();
  });
}
function compass(c: Ctx, r: number) {
  c.lineWidth = r * 0.045;
  ring(c, r);
  c.lineWidth = r * 0.02;
  ring(c, r * 0.9);
  many(36, (i) => { const a = (i * TAU) / 36; line(c, [Math.sin(a) * r * 0.9, Math.cos(a) * r * 0.9, Math.sin(a) * r * (i % 3 ? 0.85 : 0.8), Math.cos(a) * r * (i % 3 ? 0.85 : 0.8)]); c.stroke(); });
  star(c, r * 0.72);
}
/** An open book, seen from above its lower edge. */
function openBook(c: Ctx, r: number) {
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, -r * 0.42);
    c.bezierCurveTo(s * r * 0.25, -r * 0.68, s * r * 0.7, -r * 0.66, s * r, -r * 0.52);
    c.lineTo(s * r, r * 0.5);
    c.bezierCurveTo(s * r * 0.7, r * 0.36, s * r * 0.25, r * 0.36, 0, r * 0.6);
    c.stroke();
    many(3, (i) => { const y = -r * 0.26 + i * r * 0.22; c.beginPath(); c.moveTo(s * r * 0.2, y + r * 0.02); c.quadraticCurveTo(s * r * 0.5, y - r * 0.13, s * r * 0.8, y - r * 0.04); c.stroke(); });
  }
  line(c, [0, -r * 0.42, 0, r * 0.6]);
  c.stroke();
}
function hills(c: Ctx, w: number, h: number, fill = false) {
  c.beginPath();
  c.moveTo(-w / 2, h / 2);
  c.lineTo(-w * 0.2, -h * 0.22);
  c.lineTo(-w * 0.06, h * 0.06);
  c.lineTo(w * 0.14, -h * 0.42);
  c.lineTo(w / 2, h / 2);
  if (fill) c.fill(); else c.stroke();
}
function camera(c: Ctx, r: number) {
  c.beginPath();
  c.roundRect(-r, -r * 0.55, r * 2, r * 1.3, r * 0.16);
  c.moveTo(-r * 0.42, -r * 0.55);
  c.lineTo(-r * 0.28, -r * 0.82);
  c.lineTo(r * 0.28, -r * 0.82);
  c.lineTo(r * 0.42, -r * 0.55);
  c.stroke();
  c.save();
  c.translate(0, r * 0.1);
  ring(c, r * 0.44);
  ring(c, r * 0.27);
  c.restore();
  c.strokeRect(r * 0.6, -r * 0.38, r * 0.22, r * 0.14);
}
/** A leafy twig that goes up from its foot. */
function twig(c: Ctx, len: number, pairs: number, leaf: number, bend = 0.16) {
  c.lineWidth = Math.max(2, len * 0.008);
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(len * bend, -len * 0.5, 0, -len);
  c.stroke();
  many(pairs, (i) => {
    const u = 0.14 + (i / pairs) * 0.84, x = 2 * u * (1 - u) * len * bend, y = -u * len, s = leaf * (1.08 - u * 0.5);
    for (const d of [-1, 1]) around(c, x, y, () => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 0.34, -s * 0.3, s * 0.3, -s * 0.8, 0, -s); c.bezierCurveTo(-s * 0.3, -s * 0.8, -s * 0.34, -s * 0.3, 0, 0); c.fill(); }, d * 52);
  });
}
function petals(c: Ctx, n: number, r: number, wide: number) {
  many(n, (i) => { c.save(); c.rotate((i * TAU) / n); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(r * wide, -r * 0.35, r * wide * 0.9, -r * 1.02, 0, -r * 0.92); c.bezierCurveTo(-r * wide * 0.9, -r * 1.02, -r * wide, -r * 0.35, 0, 0); c.fill(); c.restore(); });
}
/** One curl of an old bookbinder's stamp, from its foot to the right. */
function curl(c: Ctx, r: number) {
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(r * 0.5, -r * 0.05, r * 1.05, -r * 0.2, r * 1.02, -r * 0.62);
  c.bezierCurveTo(r * 1.0, -r * 0.96, r * 0.52, -r * 0.94, r * 0.54, -r * 0.62);
  c.bezierCurveTo(r * 0.56, -r * 0.42, r * 0.82, -r * 0.44, r * 0.8, -r * 0.62);
  c.stroke();
  c.beginPath();
  c.arc(r * 0.78, -r * 0.62, r * 0.07, 0, TAU);
  c.fill();
  c.beginPath();
  c.moveTo(r * 0.42, -r * 0.1);
  c.quadraticCurveTo(r * 0.36, -r * 0.44, r * 0.14, -r * 0.5);
  c.quadraticCurveTo(r * 0.12, -r * 0.22, r * 0.42, -r * 0.1);
  c.fill();
}
/** A wide ornament with a point in the middle. */
function crest(c: Ctx, w: number) {
  const r = w * 0.15;
  for (const s of [1, -1]) {
    c.save();
    c.scale(s, 1);
    c.lineWidth = w * 0.009;
    curl(c, r);
    c.save();
    c.translate(r * 1.0, -r * 0.03);
    curl(c, r * 0.66);
    c.restore();
    line(c, [r * 0.3, 0, w / 2, 0]);
    c.stroke();
    c.beginPath();
    c.arc(w / 2, 0, w * 0.012, 0, TAU);
    c.fill();
    c.restore();
  }
  c.beginPath();
  c.moveTo(0, -r * 1.25);
  c.quadraticCurveTo(r * 0.34, -r * 0.6, 0, 0);
  c.quadraticCurveTo(-r * 0.34, -r * 0.6, 0, -r * 1.25);
  c.fill();
}

const inkOn = (color: string) => (isPale(color) ? '#1d1b1a' : '#f6efe0');

// ---------- The covers ----------

const kain: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('linen', 0.85);
  p.piece((x) => x.rect(0, 0, 128, H), shade(color, 0.05), 'linen', 0.85);
  p.back(128);
  p.hinge(36, 14, 0.25);
  p.hinge(130, 14, 0.5);
  p.stitch((x) => { x.moveTo(108, 0); x.lineTo(108, H); }, shade(color, 0.42), 3.5, [11, 8]);
  const metal: Metal = isPale(color) ? 'bronze' : 'silver', x0 = 214, w = 690;
  const top = H * (photo ? 0.09 : 0.235);
  const b = p.title(l.name.toUpperCase(), face(800, DISPLAY), [150, 62], w, H * 0.26, 1.04);
  const y = top + 136, low = y + b.height;
  p.press((x) => {
    x.lineWidth = 3;
    const r = H * 0.028;
    for (const [px, py, a, d] of [[960, low + 60, -1, 1], [x0, low + 130, 1, 1], [960, top + 40, -1, 1]]) {
      line(x, [px, py, px + a * 150, py, px + a * (150 + r), py + d * r, px + a * 330, py + d * r]);
      x.stroke();
      line(x, [px, py + 12, px + a * 90, py + 12]);
      x.stroke();
    }
  }, 0.7, 0.2);
  p.foil(metal, (x) => {
    x.lineWidth = 6;
    x.beginPath();
    x.roundRect(x0, top, 100, 100, 24);
    x.stroke();
    around(x, x0 + 50, top + 50, () => star(x, 38), 20);
    write(x, b, x0 - 4, y, '#000');
  });
  if (photo) p.photo(photo, x0, low + 56, w, H * 0.92 - low - 56, { sunk: true });
};

const spiral: Skin['paint'] = ({ c, p, H, photo, color, holes, deep, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('board');
  const ink = inkOn(color), x0 = 172, w = 730;
  for (const y of holes) {
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.beginPath();
    c.roundRect(24, y - 13, 50, 29, 4);
    c.fill();
    c.fillStyle = '#14110f';
    c.beginPath();
    c.roundRect(24, y - 14, 48, 28, 4);
    c.fill();
    // Two wires in each hole, and their shadow. They go on around the edge.
    if (!deep) for (const d of [-6, 6]) {
      c.lineCap = 'round';
      for (const [o, s, lw] of [[5, 'rgba(0,0,0,.35)', 9], [0, '#1b1b1e', 8], [-2, '#8d9096', 2]] as const) { c.strokeStyle = s; c.lineWidth = lw; line(c, [-10, y + d + o - 3, 50, y + d + o]); c.stroke(); }
    }
  }
  const b = p.title(l.name.toUpperCase(), face(700, OSWALD), [190, 70], w, H * 0.3, 1.1);
  const top = photo ? H * 0.13 : H * 0.29, low = top + b.height;
  p.ink(ink, (x) => { write(x, b, x0, top, '#000'); });
  if (photo) p.photo(photo, x0 + 6, low + 56, w - 30, H * 0.88 - low - 56, { edge: 16, deg: -1.5 });
  else {
    const gx = 470, gw = 420, gy = H * 0.655, n = Math.floor((H * 0.235) / 36);
    p.ink(ink, (x) => { x.lineWidth = 2; many(12, (i) => { line(x, [gx + i * 36, gy - 14, gx + i * 36, gy + n * 36 + 14]); x.stroke(); }); many(n + 1, (i) => { line(x, [gx - 14, gy + i * 36, gx + gw, gy + i * 36]); x.stroke(); }); }, 0.42);
    p.ink(ink, (x) => around(x, gx + gw * 0.62, gy + n * 18, () => { x.lineWidth = 11; openBook(x, 142); }), 0.95);
  }
  const band = color === '#eb7a2c' ? '#2b2b2f' : '#eb7a2c';
  for (const [y, d] of [[0, 1], [H, -1]]) {
    const path = (x: Ctx) => { x.moveTo(760, y - d * 8); x.lineTo(866, y - d * 8); x.lineTo(1008, y + d * 134); x.lineTo(1008, y + d * 240); };
    p.lying(path, band, 9, 0.4);
    p.piece(path, band, 'linen', 0.8, 0.7);
  }
};

const kulit: Skin['paint'] = ({ c, p, H, photo, color, holes, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('leather', 1, 1.25);
  // Worn along the edges, where hands have been.
  const g = c.createRadialGradient(540, H * 0.48, H * 0.2, 540, H * 0.5, H * 0.72);
  g.addColorStop(0, 'rgba(255,200,130,.1)');
  g.addColorStop(0.6, 'rgba(60,20,0,.06)');
  g.addColorStop(1, 'rgba(40,12,0,.42)');
  c.fillStyle = g;
  c.fillRect(0, 0, 1000, H);
  c.save();
  c.beginPath();
  c.rect(0, 0, 146, H);
  c.clip();
  p.mat('leather', 0.5, 0.9);
  c.restore();
  p.back(146, 0.5);
  p.hinge(146, 20, 0.6);
  const thread = isPale(color) ? '#8a5b34' : '#e3bd84';
  p.stitch((x) => x.roundRect(160, 24, 814, H - 48, 30), thread, 5, [15, 10]);
  p.stitch((x) => { x.moveTo(122, 0); x.lineTo(122, H); }, thread, 5, [15, 10]);
  for (const y of holes) p.stud(66, y, 24, 'brass', 'line');
  const mid = 566, w = 690;
  const b = p.title(l.name, face(600, SERIF), [168, 66], w, H * 0.24, 1.04);
  const top = photo ? H * 0.11 : H * 0.47, low = top + b.height;
  if (!photo) {
    const y = top - 116;
    p.press((x) => { x.beginPath(); x.roundRect(mid - 82, y - 82, 164, 164, 38); x.fill(); }, 1.3, 0.42);
    p.press((x) => around(x, mid, y, () => star(x, 66)), -1, 0);
  }
  p.press((x) => { write(x, b, mid, top, '#000', 'center'); }, 1, 0.46);
  if (photo) p.photo(photo, 226, low + 52, 680, H * 0.92 - low - 52, { sunk: true, round: 14 });
};

const tali: Skin['paint'] = ({ c, p, H, photo, color, holes, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('board', 0.85);
  p.press((x) => { x.lineWidth = 4; for (const a of [112, 124]) { line(x, [a, 0, a, H]); x.stroke(); } }, 0.8, 0.12);
  const cord = '#b99a72';
  for (const y of holes) { p.hole(74, y, 12); p.twine(-12, y - 3, 78, y, 14, cord); p.twine(-12, y + 9, 76, y + 4, 10, shade(cord, -0.12)); }
  p.twine(74, -10, 74, H + 10, 15, cord);
  const ink = isPale(color) ? '#2f2e2c' : '#f3ead8', mid = 556, w = 700;
  const b = p.title(l.name.toUpperCase(), face(500, DISPLAY), [112, 56], w, H * 0.2, 1.1);
  const top = H * 0.145, low = top + b.height;
  p.ink(ink, (x) => { write(x, b, mid, top, '#000', 'center'); });
  const y0 = low + 76, y1 = H * 0.88, h = y1 - y0;
  if (photo) p.photo(photo, mid - 280, y0, 560, h, { edge: 14, paper: '#fbf7ec' });
  else {
    const aw = Math.min(360, h * 0.66), r = aw / 2, cy = y0 + r;
    p.ink(ink, (x) => {
      const arch = () => { x.beginPath(); x.arc(mid, cy, r, Math.PI, 0); x.lineTo(mid + r, y1); x.lineTo(mid - r, y1); x.closePath(); };
      x.lineWidth = 5;
      arch();
      x.stroke();
      x.save();
      arch();
      x.clip();
      x.lineWidth = 4;
      around(x, mid + r * 0.3, cy + r * 0.05, () => { ring(x, r * 0.26); many(16, (i) => { const a = (i * TAU) / 16; line(x, [Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46]); x.stroke(); }); });
      around(x, mid, y1 - h * 0.23, () => { x.save(); x.globalCompositeOperation = 'destination-out'; hills(x, aw * 1.15, h * 0.42, true); x.restore(); hills(x, aw * 1.15, h * 0.42); });
      many(5, (i) => { const y = y1 - h * 0.15 + i * h * 0.036; x.save(); x.globalCompositeOperation = 'destination-out'; if (!i) x.fillRect(mid - r, y, aw, h); x.restore(); x.beginPath(); x.moveTo(mid - r, y); x.bezierCurveTo(mid - r * 0.4, y - 16, mid + r * 0.2, y + 18, mid + r, y - 4); x.stroke(); });
      x.restore();
      // The lines a draughtsman leaves.
      x.lineWidth = 2;
      for (const q of [[mid - r - 60, y1, mid + r + 60, y1], [mid + r, y0 - 40, mid + r, cy + 40], [mid - r - 60, cy, mid + r + 60, cy], [mid, y0 - 34, mid, y0 + 34]]) { line(x, q); x.stroke(); }
    }, 0.86);
  }
};

const klasik: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('linen', 0.95, 0.9);
  p.back(74, 0.5);
  p.hinge(78, 18, 0.55);
  const X = 124, W = 836, Y = 44, B = H - 88;
  p.press((x) => {
    for (const [d, lw] of [[0, 5], [12, 3], [66, 3], [76, 5]]) { x.lineWidth = lw; x.strokeRect(X + d, Y + d, W - d * 2, B - d * 2); }
    // A chain of leaves between the lines.
    x.lineWidth = 3;
    const link = (px: number, py: number, deg: number) => around(x, px, py, () => {
      x.beginPath(); x.ellipse(0, 0, 25, 13, 0, 0, TAU); x.stroke();
      x.beginPath(); x.moveTo(-14, 0); x.quadraticCurveTo(0, -11, 14, 0); x.quadraticCurveTo(0, 11, -14, 0); x.fill();
      x.beginPath(); x.arc(28, 0, 4, 0, TAU); x.fill();
      for (const s of [-1, 1]) { line(x, [20, s * 16, 28, s * 7, 36, s * 16]); x.stroke(); }
    }, deg);
    const nx = Math.round((W - 78) / 56), ny = Math.round((B - 78) / 56), dx = (W - 78) / nx, dy = (B - 78) / ny;
    many(nx, (i) => { link(X + 39 + dx * (i + 0.5), Y + 39, 0); link(X + 39 + dx * (i + 0.5), Y + B - 39, 0); });
    many(ny, (i) => { link(X + 39, Y + 39 + dy * (i + 0.5), 90); link(X + W - 39, Y + 39 + dy * (i + 0.5), 90); });
    x.lineWidth = 4;
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      x.save();
      x.translate(sx > 0 ? X + 88 : X + W - 88, sy > 0 ? Y + 88 : Y + B - 88);
      x.scale(sx, sy);
      x.save(); x.translate(4, 44); x.rotate(-0.1); x.scale(1, -1); curl(x, 62); x.restore();
      x.save(); x.translate(44, 4); x.rotate(0.1); x.scale(-1, 1); x.rotate(1.57); curl(x, 62); x.restore();
      x.save(); x.translate(8, 8); x.rotate(0.785 + 1.57); twig(x, -96, 4, 20, 0); x.restore();
      x.restore();
    }
  }, 1.1, 0.32);
  // The raised bands on the back.
  for (const v of [0.16, 0.38, 0.62, 0.84]) p.press((x) => { x.beginPath(); x.roundRect(-10, v * H - 13, 66, 26, 10); x.fill(); }, -1, 0);
  const mid = X + W / 2, w = W - 260, metal: Metal = isPale(color) ? 'bronze' : 'gold';
  const b = p.title(l.name.toUpperCase(), face(600, CINZEL), [124, 54], w, H * 0.24, 1.12);
  const top = H * 0.215, low = top + b.height;
  const y0 = low + (photo ? 122 : 100), y1 = H * 0.86, cy = (y0 + y1) / 2, r = Math.min(158, (y1 - y0) / 2 - 24);
  p.foil(metal, (x) => {
    around(x, mid, top - 22, () => crest(x, 420));
    write(x, b, mid, top, '#000', 'center');
    x.save(); x.translate(mid, low + 22); x.scale(1, -1); crest(x, 420); x.restore();
    if (photo) { x.lineWidth = 5; x.strokeRect(mid - 236, y0 + 10, 472, y1 - y0 - 10); x.lineWidth = 2.5; x.strokeRect(mid - 246, y0, 492, y1 - y0 + 10); }
    else {
      around(x, mid, cy, () => {
        x.lineWidth = 5;
        many(8, (i) => { x.save(); x.rotate((i * TAU) / 8); x.beginPath(); x.moveTo(0, -r * 1.32); x.quadraticCurveTo(r * 0.12, -r * 1.12, 0, -r * 1.03); x.quadraticCurveTo(-r * 0.12, -r * 1.12, 0, -r * 1.32); x.fill(); x.lineWidth = 3.5; for (const d of [1, -1]) { x.save(); x.scale(d, 1); x.translate(r * 0.06, -r * 1.04); curl(x, r * 0.3); x.restore(); } x.restore(); });
        compass(x, r);
      });
    }
  });
  if (photo) p.photo(photo, mid - 224, y0 + 22, 448, y1 - y0 - 34, { sunk: true });
};

const jahit: Skin['paint'] = ({ c, p, H, photo, color, holes, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('board');
  const ink = isPale(color) ? '#22211f' : '#f4ecda', x0 = 168, w = 690, mid = x0 + w / 2;
  const b = p.title(l.name.toUpperCase(), face(700, STENCIL), [176, 68], w, H * 0.24, 0.98);
  const top = H * 0.44 - (photo ? H * 0.34 : b.height * 0.2), low = top + b.height;
  p.ink(ink, (x) => write(x, b, mid, top, '#000', 'center'), 0.94, 1);
  p.ink(ink, (x) => { x.lineWidth = 5; x.beginPath(); x.moveTo(x0, low + 24); x.quadraticCurveTo(mid, low + 18, x0 + w, low + 26); x.stroke(); });
  const dots = (x: Ctx, dx: number, dy: number, n: number, m: number) => many(n * m, (i) => { x.beginPath(); x.arc(dx + (i % n) * 24, dy + Math.floor(i / n) * 24, 2.6, 0, TAU); x.fill(); });
  const cross = (x: Ctx, a: number, y: number) => { x.lineWidth = 2; line(x, [a - 46, y, a + 46, y - 2]); x.stroke(); line(x, [a, y - 46, a + 2, y + 46]); x.stroke(); };
  /** A sketched print with something in it. */
  const print = (x: Ctx, a: number, y: number, r: number, deg: number, inside: () => void) => around(x, a, y, () => {
    x.lineWidth = 4;
    for (const d of [0, 3]) { line(x, [-r - d, -r * 1.1, r + d, -r * 1.1 - d, r, r * 1.25 + d, -r + d, r * 1.25], true); x.stroke(); x.lineWidth = 2; }
    x.lineWidth = 3;
    x.strokeRect(-r * 0.82, -r * 0.92, r * 1.64, r * 1.6);
    x.save();
    x.translate(0, -r * 0.12);
    inside();
    x.restore();
    line(x, [-r * 0.5, r * 0.97, r * 0.42, r * 0.95]);
    x.stroke();
  }, deg);
  if (photo) p.photo(photo, x0 + 14, low + 74, w - 28, H * 0.93 - low - 74, { edge: 16, deg: 1.2 });
  else p.ink(ink, (x) => {
    const u = Math.min(1, (top - 60) / 390), y = 40 + (top - 40) / 2;
    around(x, x0 + 150, y, () => { x.lineWidth = 5; camera(x, 116); x.lineWidth = 2; camera(x, 120); many(9, (i) => { line(x, [-104 + i * 9, 78, -90 + i * 9, 56]); x.stroke(); }); }, -5, u);
    dots(x, x0 + 306, y - 110 * u, 6, Math.round(9 * u));
    print(x, x0 + 566, y, 118 * u, 5, () => { hills(x, 190 * u, 120 * u); x.beginPath(); x.arc(-56 * u, -62 * u, 20 * u, 0, TAU); x.stroke(); many(7, (i) => { line(x, [(-60 + i * 22) * u, 58 * u, (-40 + i * 22) * u, 22 * u]); x.stroke(); }); });
    cross(x, x0 + 420, 66);
    const z0 = low + 76, z = z0 + (H - 50 - z0) / 2, k = Math.min(1, (H - z0 - 60) / 380);
    print(x, x0 + 128, z, 116 * k, -4, () => around(x, 0, 0, () => { x.lineWidth = 3; star(x, 64); ring(x, 82); }, 0, k));
    dots(x, x0 + 286, z - 100 * k, 7, Math.round(9 * k));
    around(x, x0 + 572, z, () => { x.lineWidth = 6; openBook(x, 118); x.lineWidth = 2; openBook(x, 122); }, 4, k);
    x.lineWidth = 4;
    x.beginPath(); x.moveTo(x0 + 262, z + 150 * k); x.bezierCurveTo(x0 + 330, z + 190 * k, x0 + 400, z + 180 * k, x0 + 446, z + 138 * k); x.stroke();
    line(x, [x0 + 420, z + 136 * k, x0 + 448, z + 136 * k, x0 + 446, z + 166 * k]); x.stroke();
    cross(x, x0 + 20, H - 74);
    cross(x, x0 + 664, H - 84);
  }, 0.86);
  const threads = ['#e9e0cc', '#e9e0cc', '#5b7f8f', '#4d7a86', '#b5523c', '#e9e0cc', '#c98a3a', '#e9e0cc', '#6f8c97'];
  holes.forEach((y, i) => { const k = threads[i % threads.length]; p.hole(64, y, 13); p.twine(-12, y - 9, 66, y - 3, 12, k); p.twine(-12, y + 8, 66, y + 4, 12, shade(k, -0.1)); p.twine(4, y - 12, 14, y + 12, 9, k); });
};

const neon: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  // Light needs the dark around it.
  c.fillStyle = shade(color, isPale(color) ? -0.7 : -0.12);
  c.fillRect(0, 0, 1000, H);
  p.mat('carbon', 1, 0.75);
  const g = c.createRadialGradient(600, H * 0.46, 60, 600, H * 0.5, H * 0.66);
  g.addColorStop(0, 'rgba(0,0,0,.2)');
  g.addColorStop(1, 'rgba(0,0,0,.62)');
  c.fillStyle = g;
  c.fillRect(0, 0, 1000, H);
  const L = 206, R = 952, T = 44, B = H - 44, il = 300, ir = 862, it = H * 0.24, ib = H * 0.77;
  c.strokeStyle = 'rgba(190,200,220,.2)';
  c.lineWidth = 2;
  const between = (a: number, b: number, u: number) => a + (b - a) * u;
  many(9, (i) => { const u = i / 8; line(c, [between(L, R, u), T, between(il, ir, u), it]); c.stroke(); line(c, [between(L, R, u), B, between(il, ir, u), ib]); c.stroke(); line(c, [L, between(T, B, u), il, between(it, ib, u)]); c.stroke(); line(c, [R, between(T, B, u), ir, between(it, ib, u)]); c.stroke(); });
  many(8, (i) => { const u = 1 - (1 - i / 7) ** 1.7; c.strokeRect(between(L, il, u), between(T, it, u), between(R, ir, u) - between(L, il, u), between(B, ib, u) - between(T, it, u)); });
  const glow = c.createLinearGradient(L, B, R, T), k = c.getTransform().a;
  glow.addColorStop(0, '#27e3f0');
  glow.addColorStop(0.45, '#35cdf4');
  glow.addColorStop(0.62, '#9a63f5');
  glow.addColorStop(1, '#8f4df0');
  const lit = (draw: () => void, spread = 26) => { for (const s of [spread, spread * 0.4]) { c.save(); c.shadowColor = '#3fa9ff'; c.shadowBlur = s * k; c.strokeStyle = c.fillStyle = glow; c.lineJoin = 'miter'; draw(); c.restore(); } };
  const y1 = H * 0.33, y2 = H * 0.66;
  lit(() => {
    c.lineWidth = 6;
    line(c, [L + 40, T, 640, T, 664, T + 24, 850, T + 24, 876, T, R - 44, T, R, T + 44, R, y1, R - 28, y1 + 28, R - 28, y2 - 28, R, y2, R, B - 44, R - 44, B, L + 40, B, L, B - 40, L, y2, L + 30, y2 - 30, L + 30, y1 + 30, L, y1, L, T + 40], true);
    c.stroke();
    c.lineWidth = 3;
    line(c, [L + 14, y1 + 40, L + 14, y2 - 60, L - 2, y2 - 44]); c.stroke();
    line(c, [R - 44, B - 14, 720, B - 14, 700, B - 30]); c.stroke();
    line(c, [R - 12, T + 90, R - 12, T + 230]); c.stroke();
    for (const [x, y, q] of [[684, T + 3, 6], [L + 10, y1 + 60, 0]]) many(q, (i) => { line(c, [x + i * 21, y + 14, x + 8 + i * 21, y, x + 18 + i * 21, y, x + 10 + i * 21, y + 14], true); c.fill(); });
    many(6, (i) => { line(c, [R - 24, y2 - 30 + i * 22, R - 8, y2 - 44 + i * 22, R - 8, y2 - 32 + i * 22, R - 24, y2 - 18 + i * 22], true); c.fill(); });
    line(c, [R, T, R, T + 26, R - 26, T], true); c.fill();
    line(c, [R, B, R - 34, B, R, B - 34], true); c.fill();
  });
  // The hinge, screwed on.
  p.piece((x) => x.rect(0, 0, 96, H), '#1c1d21', 'carbon', 1, 0.75);
  p.back(96, 0.65);
  p.hinge(100, 12, 0.8);
  const steel = c.createLinearGradient(104, 0, 176, 0);
  ['#0e0f11', '#33363b', '#212327', '#17181b'].forEach((s, i) => steel.addColorStop(i / 3, s));
  p.lying((x) => x.roundRect(104, -12, 72, H + 24, 4), '#17181b', 12, 0.7);
  c.fillStyle = steel;
  c.fillRect(104, 0, 72, H);
  for (const v of [0.045, 0.37, 0.63, 0.955]) p.stud(140, v * H, 15, 'iron', 'hex');
  for (const v of [0.155, 0.845]) {
    const y = v * H;
    p.lying((x) => { x.roundRect(6, y - 62, 72, 124, 6); x.roundRect(100, y - 62, 82, 124, 12); }, '#26282c', 10, 0.8);
    many(5, (i) => { const yy = y - 58 + i * 23.5; const r = c.createLinearGradient(48, 0, 108, 0); ['#0c0d0f', '#4c5057', '#1a1b1e'].forEach((s, n) => r.addColorStop(n / 2, s)); c.fillStyle = r; c.beginPath(); c.roundRect(48, yy, 60, 21, 4); c.fill(); });
    for (const d of [-34, 34]) { p.stud(146, y + d, 16, 'iron', 'hex'); p.stud(26, y + d, 13, 'iron', 'hex'); }
  }
  const x0 = 316, w = 532;
  const b = p.title(l.name.toUpperCase(), face(700, ORBITRON), [112, 46], w, H * 0.2, 1.14);
  const top = photo ? H * 0.27 : H * 0.49 - b.height / 2, low = top + b.height;
  lit(() => { write(c, b, x0, top, glow as unknown as string); }, 18);
  lit(() => {
    c.fillRect(x0, top - 30, 96, 12);
    c.lineWidth = 4;
    line(c, [x0 + 96, top - 22, x0 + 340, top - 22, x0 + 354, top - 32, x0 + w, top - 32]); c.stroke();
    many(5, (i) => { line(c, [x0 + 362 + i * 18, top - 14, x0 + 370 + i * 18, top - 26, x0 + 380 + i * 18, top - 26, x0 + 372 + i * 18, top - 14], true); c.fill(); });
    c.fillRect(x0, low + 14, 76, 12);
    line(c, [x0 + 76, low + 20, x0 + 190, low + 20, x0 + 202, low + 28, x0 + w, low + 28]); c.stroke();
  }, 12);
  if (photo) p.photo(photo, x0, low + 66, w, ib - low - 80, { edge: 3, paper: '#35cdf4', round: 10 });
};

const papan: Skin['paint'] = ({ c, p, H, photo, color, holes, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('board');
  const ink = inkOn(color), x0 = 220, w = 690;
  const b = p.title(l.name.toUpperCase(), face(900, DISPLAY), [158, 62], w, H * 0.22, 1);
  const top = H * 0.07, low = top + b.height;
  p.ink(ink, (x) => { write(x, b, x0 - 6, top, '#000'); }, 0.95);
  const y0 = low + 48, h = H * 0.93 - y0, n = 6, cell = w / n, m = Math.max(3, Math.round(h / cell)), ch = h / m;
  const bx = x0 + w * 0.36, bw = w * 0.64, by = y0 + ch, bh = h - ch;
  p.press((x) => {
    x.lineWidth = 3;
    x.strokeRect(x0, y0, w, h);
    many(n * m, (i) => { const a = x0 + (i % n) * cell, y = y0 + Math.floor(i / n) * ch; if (a + cell * 0.6 > bx && y + ch * 0.6 > by) return; x.beginPath(); x.roundRect(a + 5, y + 5, cell - 10, ch - 10, 3); x.stroke(); });
  }, 0.9, 0.1);
  if (photo) p.photo(photo, bx - 6, by + 4, bw + 2, bh - 10, { sunk: true, round: 18 });
  else {
    const mx = bx + bw / 2, my = by + bh / 2, r = Math.min(bw / 2 - 40, bh / 2 - 60);
    p.press((x) => { x.lineWidth = 5; x.beginPath(); x.roundRect(bx + 6, by + 8, bw - 10, bh - 14, 40); x.stroke(); x.lineWidth = 3; x.beginPath(); x.roundRect(bx + 22, by + 24, bw - 42, bh - 46, 28); x.stroke(); around(x, mx, my, () => compass(x, r)); }, 1.1, 0.14);
  }
  p.piece((x) => x.rect(0, 0, 160, H), '#1d1e21', 'linen', 0.9, 0.9);
  p.back(160, 0.5);
  p.hinge(84, 16, 0.4);
  c.fillStyle = 'rgba(0,0,0,.4)';
  c.fillRect(160, 0, 4, H);
  p.twine(54, holes[0], 54, holes[holes.length - 1], 9, '#2b2c30');
  for (const y of holes) { p.twine(-10, y, 54, y, 9, '#2b2c30'); p.eyelet(54, y, 21); }
  for (const [y, d] of [[0, 1], [H, -1]]) {
    const path = (x: Ctx) => { x.moveTo(880, y); x.lineTo(1000, y); x.lineTo(1000, y + d * 120); x.lineTo(972, y + d * 104); x.lineTo(966, y + d * 34); x.lineTo(896, y + d * 28); x.closePath(); };
    p.lying(path, '#55504a', 8, 0.6);
    c.save();
    c.beginPath(); path(c); c.clip();
    const g = c.createLinearGradient(880, y, 1000, y + d * 120);
    ['#8b857b', '#4a463f', '#a39c90', '#35322d'].forEach((q, i) => g.addColorStop(i / 3, q));
    c.fillStyle = g;
    c.fillRect(860, y - 130, 160, 260);
    c.restore();
  }
};

const marmar: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('marble', 1, 1.5);
  const hide = '#4a2a1c';
  const parts = [(x: Ctx) => x.rect(0, 0, 196, H), (x: Ctx) => { x.moveTo(806, 0); x.lineTo(1000, 0); x.lineTo(1000, 194); }, (x: Ctx) => { x.moveTo(806, H); x.lineTo(1000, H); x.lineTo(1000, H - 194); }];
  for (const q of parts) { p.lying(q, hide, 6, 0.6); p.piece(q, hide, 'leather', 1, 0.8); }
  p.back(196, 0.5);
  p.hinge(92, 20, 0.55);
  const mid = 584, w = 520;
  const b = p.title(l.name.toUpperCase(), face(600, CINZEL), [100, 48], w, H * 0.22, 1.12);
  const lh = Math.max(280, b.height + 162), top = photo ? H * 0.09 : H * 0.42 - lh / 2;
  p.foil('gold', (x) => { x.lineWidth = 5; line(x, [186, 0, 186, H]); x.stroke(); line(x, [178, 0, 178, H]); x.lineWidth = 2; x.stroke(); x.lineWidth = 5; line(x, [796, 0, 1000, 204]); x.stroke(); line(x, [796, H, 1000, H - 204]); x.stroke(); for (const v of [0.14, 0.32, 0.5, 0.68, 0.86]) { line(x, [0, v * H, 74, v * H]); x.stroke(); } });
  const lx = mid - w / 2 - 44, lw = w + 88;
  p.lying((x) => x.roundRect(lx, top, lw, lh, 5), '#f6ecd3', 7, 0.5);
  p.piece((x) => x.roundRect(lx, top, lw, lh, 5), '#f4e8cc', 'board', 0.6);
  p.foil('gold', (x) => { x.lineWidth = 6; x.strokeRect(lx + 16, top + 16, lw - 32, lh - 32); x.lineWidth = 2; x.strokeRect(lx + 26, top + 26, lw - 52, lh - 52); around(x, mid, top + lh - 92, () => { x.save(); x.scale(1, -1); crest(x, 230); x.restore(); }); });
  p.ink('#33251c', (x) => { write(x, b, mid, top + (lh - 110 - b.height) / 2 + 14, '#000', 'center'); });
  if (photo) p.photo(photo, lx, top + lh + 60, lw, H * 0.92 - top - lh - 60, { edge: 14, paper: '#f6ecd3' });
};

const batik: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  const cream = '#f3dfae', deep = shade(color, isPale(color) ? -0.7 : -0.42), warm = isPale(color) ? '#a5452f' : '#d98a3d';
  // Hibiscus in rows that jump by half, with leaves, tendrils and dots of wax.
  const S = 236;
  for (let row = -1; row * S * 0.86 < H + S; row++) for (let col = -1; col < 6; col++) {
    const x = col * S + (row % 2 ? S / 2 : 0) + 60, y = row * S * 0.86 + 60, turn = ((row * 7 + col * 5) % 6) * 24;
    around(c, x, y, () => {
      c.fillStyle = deep;
      many(3, (i) => { c.save(); c.rotate((i * TAU) / 3 + 0.5); c.translate(0, -58); c.beginPath(); c.moveTo(0, 10); c.bezierCurveTo(38, -8, 30, -52, 0, -70); c.bezierCurveTo(-30, -52, -38, -8, 0, 10); c.fill(); c.strokeStyle = cream; c.lineWidth = 2.6; c.stroke(); line(c, [0, 6, 0, -58]); c.stroke(); many(4, (n) => { line(c, [0, -6 - n * 13, 14 - n * 2, -17 - n * 13]); c.stroke(); line(c, [0, -6 - n * 13, -14 + n * 2, -17 - n * 13]); c.stroke(); }); c.restore(); });
      c.fillStyle = cream;
      petals(c, 5, 74, 0.56);
      c.fillStyle = warm;
      petals(c, 5, 66, 0.5);
      c.strokeStyle = cream;
      c.lineWidth = 2;
      many(15, (i) => { const a = (i * TAU) / 15 - 0.21; if (i % 3 === 2) return; line(c, [Math.sin(a) * 16, -Math.cos(a) * 16, Math.sin(a) * 46, -Math.cos(a) * 46]); c.stroke(); });
      c.fillStyle = deep;
      c.beginPath(); c.arc(0, 0, 13, 0, TAU); c.fill();
      c.strokeStyle = cream; c.lineWidth = 5; line(c, [0, 0, 26, -34]); c.stroke();
      c.fillStyle = cream;
      for (const [a, z] of [[26, -36], [34, -28], [20, -42]]) { c.beginPath(); c.arc(a, z, 5, 0, TAU); c.fill(); }
    }, turn);
    around(c, x + S / 2, y, () => { c.fillStyle = cream; many(9, (i) => { const a = i * 0.8, r = 5 + i * 4; c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, 3.4 - i * 0.2, 0, TAU); c.fill(); }); }, turn);
  }
  p.mat('linen', 0.6, 0.8);
  p.piece((x) => x.rect(0, 0, 130, H), deep, 'linen', 0.9);
  p.back(130);
  p.hinge(130, 14, 0.5);
  const mid = 566, w = 560;
  const b = p.title(l.name.toUpperCase(), face(600, CINZEL), [112, 50], w, H * 0.24, 1.1);
  const ph = photo ? H * 0.36 : 0, bh = b.height + 176 + ph, top = H * 0.48 - bh / 2, bx = mid - w / 2 - 60, bw = w + 120;
  const panel = (x: Ctx, d: number) => { const q = 40; x.moveTo(bx + d + q, top + d); x.lineTo(bx + bw - d - q, top + d); x.quadraticCurveTo(bx + bw - d - q, top + d + q, bx + bw - d, top + d + q); x.lineTo(bx + bw - d, top + bh - d - q); x.quadraticCurveTo(bx + bw - d - q, top + bh - d - q, bx + bw - d - q, top + bh - d); x.lineTo(bx + d + q, top + bh - d); x.quadraticCurveTo(bx + d + q, top + bh - d - q, bx + d, top + bh - d - q); x.lineTo(bx + d, top + d + q); x.quadraticCurveTo(bx + d + q, top + d + q, bx + d + q, top + d); x.closePath(); };
  p.lying((x) => panel(x, 0), deep, 8, 0.5);
  p.piece((x) => panel(x, 0), deep, 'linen', 0.9);
  p.foil('gold', (x) => {
    for (const [d, lw] of [[14, 5], [26, 2.5]]) { x.lineWidth = lw; x.beginPath(); panel(x, d); x.stroke(); }
    write(x, b, mid, top + 104, '#000', 'center');
    around(x, mid, top + 78, () => crest(x, 230));
  });
  if (photo) p.photo(photo, bx + 62, top + b.height + 130, bw - 124, ph - 26, { sunk: true, round: 6 });
};

const bunga: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  const pale = isPale(color), greens = pale ? ['#4f6b4a', '#7f9a68', '#365140'] : ['#6f8f6a', '#a3b88a', '#46684f'];
  const deg = (n: number) => (n * Math.PI) / 180;
  const flower = (x: number, y: number, r: number, tone: string, heart: string, n = 6) => around(c, x, y, () => {
    c.save(); c.shadowColor = '#0006'; c.shadowBlur = 10 * c.getTransform().a; c.fillStyle = shade(tone, -0.16); petals(c, n, r, 0.5); c.restore();
    c.save(); c.rotate(deg(12)); c.fillStyle = tone; petals(c, n, r * 0.9, 0.42); c.restore();
    c.strokeStyle = shade(tone, -0.3); c.lineWidth = 2;
    many(n * 3, (i) => { const a = (i * TAU) / (n * 3) + deg(12); line(c, [Math.sin(a) * r * 0.22, -Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.56, -Math.cos(a) * r * 0.56]); c.stroke(); });
    c.fillStyle = heart; c.beginPath(); c.arc(0, 0, r * 0.2, 0, TAU); c.fill();
    c.fillStyle = shade(heart, -0.35); many(11, (i) => { c.beginPath(); c.arc(Math.cos(i * 2.4) * r * 0.05 * Math.sqrt(i + 1), Math.sin(i * 2.4) * r * 0.05 * Math.sqrt(i + 1), r * 0.025, 0, TAU); c.fill(); });
  }, x % 60);
  const leafy = (x: number, y: number, d: number, len: number, tone: number, leaf = 74, bend = 0.16) => around(c, x, y, () => { c.fillStyle = c.strokeStyle = greens[tone]; twig(c, len, Math.round(len / 46), leaf, bend); }, d);
  const berries = (x: number, y: number, d: number) => around(c, x, y, () => { c.strokeStyle = greens[1]; c.lineWidth = 4; many(5, (i) => { const a = deg(-50 + i * 25); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.sin(a) * 40, -70, Math.sin(a) * 120, -Math.cos(a) * 130); c.stroke(); c.fillStyle = '#c9543f'; c.beginPath(); c.arc(Math.sin(a) * 120, -Math.cos(a) * 130, 14, 0, TAU); c.fill(); c.fillStyle = '#fff6'; c.beginPath(); c.arc(Math.sin(a) * 120 - 4, -Math.cos(a) * 130 - 5, 4, 0, TAU); c.fill(); }); }, d);
  leafy(1010, 60, -118, 460, 2, 96); leafy(900, -30, 196, 420, 0, 82, -0.16); leafy(1020, 250, -164, 330, 1, 60); leafy(620, -20, 214, 240, 1, 56); berries(740, 90, 205);
  leafy(130, H + 20, 28, 560, 2, 100); leafy(200, H + 10, 62, 520, 0, 84, -0.14); leafy(110, H - 230, 14, 340, 1, 62); leafy(560, H + 30, 66, 330, 1, 60); berries(470, H - 80, 40); leafy(1020, H + 10, -28, 330, 0, 76);
  flower(884, 128, 118, '#e9a79a', '#efc25e'); flower(716, 44, 74, '#f2e3c4', '#d99a3e', 8); flower(962, 326, 66, '#f0c46a', '#8a4a2a', 8);
  flower(232, H - 130, 128, '#e58f7d', '#f0c867'); flower(414, H - 54, 82, '#f3e6cb', '#d99a3e', 8); flower(176, H - 322, 70, '#c98fb0', '#f0d078', 5); flower(908, H - 60, 76, '#e9a79a', '#efc25e', 5);
  p.mat('linen', 0.62, 0.8);
  p.back(96, 0.4);
  p.hinge(98, 14, 0.45);
  const mid = 556, w = 640;
  const b = p.title(l.name, face('italic 500', SERIF), [150, 60], w, H * 0.24, 1.04);
  const top = photo ? H * 0.24 : H * 0.47 - b.height / 2, low = top + b.height;
  p.foil(pale ? 'bronze' : 'gold', (x) => { write(x, b, mid, top, '#000', 'center'); x.lineWidth = 3; line(x, [mid - 90, low + 22, mid + 90, low + 22]); x.stroke(); });
  if (photo) p.photo(photo, mid - 210, low + 62, 420, Math.min(460, H * 0.76 - low - 62), { edge: 14, deg: -2 });
};

const sekolah: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  // The black and white marbling of a school notebook: blots, each with a bay in it.
  let a = 77;
  const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
  c.fillStyle = '#f2f0ea';
  many(Math.round(H * 0.86), () => {
    const x = 120 + r() * 890, y = r() * H, s = 5 + r() ** 2 * 26, n = 7, turn = r() * 6;
    c.beginPath();
    many(n + 1, (i) => { const q = turn + (i * TAU) / n, d = s * (0.45 + r() * 0.9), px = x + Math.cos(q) * d * 1.5, py = y + Math.sin(q) * d; if (i) c.quadraticCurveTo(x + Math.cos(q - 0.45) * s * (0.5 + r() * 0.5), y + Math.sin(q - 0.45) * s * 0.7, px, py); else c.moveTo(px, py); });
    c.fill();
  });
  p.mat('board', 0.5);
  const tape = '#a8322d';
  p.piece((x) => x.rect(0, 0, 150, H), tape, 'linen', 0.9, 0.8);
  p.back(150, 0.45);
  p.hinge(150, 9, 0.5);
  const bx = 262, bw = 610, mid = bx + bw / 2, w = bw - 100;
  const b = p.title(l.name, face(500, HAND), [150, 66], w, H * 0.2, 0.98);
  const bh = Math.max(250, b.height + 136), top = photo ? H * 0.09 : H * 0.2, ty = top + (bh - b.height) / 2 - 8;
  p.lying((x) => x.roundRect(bx, top, bw, bh, 20), '#f7f1e0', 5, 0.4);
  p.piece((x) => x.roundRect(bx, top, bw, bh, 20), '#f7f1e0', 'board', 0.55);
  p.ink('#1f1e20', (x) => { x.lineWidth = 5; x.beginPath(); x.roundRect(bx + 14, top + 14, bw - 28, bh - 28, 12); x.stroke(); x.lineWidth = 2; x.beginPath(); x.roundRect(bx + 23, top + 23, bw - 46, bh - 46, 7); x.stroke(); x.lineWidth = 2.5; many(b.lines.length, (i) => { const y = ty + 6 + b.step * (i + 0.88); line(x, [bx + 50, y, bx + bw - 50, y]); x.stroke(); }); });
  p.ink('#24458f', (x) => { write(x, b, mid, ty, '#000', 'center'); }, 0.92);
  if (photo) { p.photo(photo, bx + 10, top + bh + 70, bw - 20, H * 0.92 - top - bh - 70, { edge: 18, deg: 2 }); }
};

const malam: Skin['paint'] = ({ c, p, H, photo, color: day, ...l }) => {
  const color = isPale(day) ? shade(day, -0.5) : day;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, shade(color, -0.55));
  g.addColorStop(0.5, color);
  g.addColorStop(0.8, shade(color, 0.3));
  g.addColorStop(1, '#e8a98a');
  c.fillStyle = g;
  c.fillRect(0, 0, 1000, H);
  let a = 41;
  const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
  // The milky way.
  c.save();
  c.translate(560, H * 0.32);
  c.rotate(-0.7);
  c.scale(1, 0.24);
  const m = c.createRadialGradient(0, 0, 0, 0, 0, 700);
  m.addColorStop(0, 'rgba(235,225,255,.3)');
  m.addColorStop(1, 'rgba(235,225,255,0)');
  c.fillStyle = m;
  c.fillRect(-800, -800, 1600, 1600);
  c.restore();
  many(190, () => { const s = r() ** 3 * 3.4 + 0.9; c.fillStyle = `rgba(255,250,235,${0.35 + r() * 0.6})`; c.beginPath(); c.arc(r() * 1000, r() ** 1.3 * H * 0.72, s, 0, TAU); c.fill(); });
  [[0.71, 0.13, -0.1], [0.79, 0.12, -0.34], [0.88, 0.1, -0.62]].forEach(([y, h, by], n) => {
    c.fillStyle = shade(color, by);
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= 1000; x += 20) c.lineTo(x, y * H - h * H * (0.5 * Math.abs(Math.sin(x / (170 - n * 26) + n * 2)) + 0.22 * Math.sin(x / 61 + n) + 0.05 * Math.sin(x / 17)));
    c.lineTo(1000, H);
    c.fill();
  });
  c.fillStyle = shade(color, -0.74);
  many(34, (i) => { const x = i * 31 + r() * 14, h = 50 + r() * 90, y = H - 30 + r() * 24; many(3, (k) => { c.beginPath(); c.moveTo(x, y - h + k * h * 0.2); c.lineTo(x + 12 + k * 7, y - h * 0.52 + k * h * 0.24); c.lineTo(x - 12 - k * 7, y - h * 0.52 + k * h * 0.24); c.fill(); }); });
  c.fillRect(0, H - 44, 1000, 50);
  p.mat('board', 0.35);
  p.back(80, 0.45);
  p.hinge(84, 14, 0.4);
  const mid = 546, w = 720, cy = H * 0.2, R = 92;
  const b = p.title(l.name.toUpperCase(), face(600, CINZEL), [122, 54], w, H * 0.2, 1.1);
  const top = photo ? H * 0.12 : H * 0.36, low = top + b.height;
  p.foil('silver', (x) => {
    if (!photo) {
      around(x, mid, cy, () => {
        x.beginPath(); x.arc(0, 0, R, 0.5, 5.4); x.bezierCurveTo(-R * 0.35, -R * 0.62, -R * 0.35, R * 0.62, Math.cos(0.5) * R, Math.sin(0.5) * R); x.fill();
        x.lineWidth = 2.5;
        ring(x, R * 1.45);
        many(48, (i) => { const q = (i * TAU) / 48, d = i % 4 ? 1.52 : 1.62; line(x, [Math.cos(q) * R * 1.45, Math.sin(q) * R * 1.45, Math.cos(q) * R * d, Math.sin(q) * R * d]); x.stroke(); });
        around(x, R * 0.42, -R * 0.06, () => star(x, R * 0.3));
      });
      const net = [[196, 0.1], [262, 0.15], [236, 0.21], [330, 0.09], [820, 0.12], [894, 0.17], [860, 0.24], [936, 0.27], [772, 0.2]];
      x.lineWidth = 2;
      for (const [i, j] of [[0, 1], [1, 2], [1, 3], [4, 5], [5, 6], [6, 7], [6, 8]]) { line(x, [net[i][0], net[i][1] * H, net[j][0], net[j][1] * H]); x.stroke(); }
      for (const [q, y] of net) around(x, q, y * H, () => star(x, 15));
    }
    write(x, b, mid, top, '#000', 'center');
  });
  if (photo) p.photo(photo, mid - 290, low + 54, 580, H * 0.9 - low - 54, { edge: 12, paper: '#eef0f5', round: 4 });
};

const kembara: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('grain', 1, 0.9);
  p.back(50, 0.4);
  p.hinge(54, 12, 0.35);
  const mid = 526, w = 740, metal: Metal = isPale(color) ? 'bronze' : 'gold';
  const b = p.title(l.name.toUpperCase(), face(600, CINZEL), [128, 56], w, H * 0.2, 1.1);
  const top = H * 0.09, low = top + b.height, y0 = low + 60, y1 = H * 0.93, cy = (y0 + y1) / 2, r = Math.min(290, (y1 - y0) / 2 - 30);
  p.foil(metal, (x) => {
    write(x, b, mid, top, '#000', 'center');
    if (photo) { x.lineWidth = 5; x.beginPath(); x.roundRect(mid - 322, y0 + 6, 644, y1 - y0 - 12, 22); x.stroke(); return; }
    around(x, mid, cy, () => {
      x.lineWidth = 6;
      ring(x, r);
      x.lineWidth = 3.5;
      for (const k of [0.36, 0.74]) { x.beginPath(); x.ellipse(0, 0, r * k, r, 0, 0, TAU); x.stroke(); }
      line(x, [0, -r, 0, r]); x.stroke();
      for (const v of [-0.62, -0.32, 0, 0.32, 0.62]) { const d = Math.sqrt(1 - v * v) * r; line(x, [-d, v * r, d, v * r]); x.stroke(); }
      // The route, with a paper plane at its end.
      x.save();
      x.rotate(-0.42);
      x.lineWidth = 5;
      x.setLineDash([20, 15]);
      x.beginPath(); x.ellipse(0, 0, r * 1.3, r * 0.42, 0, 0.35, 5.2); x.stroke();
      x.restore();
      x.save();
      x.translate(r * 0.82, -r * 0.84);
      x.rotate(0.5);
      x.scale(r / 200, r / 200);
      x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(0, 0, 62, 0, TAU); x.fill(); x.restore();
      line(x, [-50, 6, 52, -40, 14, 48, -6, 20], true); x.fill();
      x.save(); x.globalCompositeOperation = 'destination-out'; x.lineWidth = 5; line(x, [52, -40, -8, 20, -12, 46]); x.stroke(); x.restore();
      x.restore();
    });
  });
  if (photo) p.photo(photo, mid - 304, y0 + 24, 608, y1 - y0 - 48, { sunk: true, round: 12 });
  // Stamps from other countries, pressed in without ink.
  else p.press((x) => { x.lineWidth = 4; around(x, 800, H * 0.89, () => { ring(x, 82); x.lineWidth = 2; ring(x, 70); star(x, 40); }, 14); around(x, 196, low + 130, () => { x.lineWidth = 4; x.beginPath(); x.roundRect(-92, -48, 184, 96, 12); x.stroke(); x.lineWidth = 2; x.beginPath(); x.roundRect(-82, -38, 164, 76, 8); x.stroke(); hills(x, 110, 50); }, -14); }, 0.7, 0.12);
};

const retro: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  const pale = isPale(color), tones = ['#7a2f24', '#c8502e', '#e88b35', '#f1bd54', '#3e8078'];
  // Five stripes come down the cover and turn away over the edge.
  const x0 = 170, sw = 46, y = H * 0.56, R = 330;
  c.lineWidth = sw + 1;
  tones.forEach((s, i) => { c.strokeStyle = s; c.beginPath(); c.moveTo(x0 + i * sw + sw / 2, -10); c.lineTo(x0 + i * sw + sw / 2, y); c.arc(x0 + R + sw * 2.5, y, R + sw * 2 - i * sw, Math.PI, Math.PI / 2, true); c.lineTo(1010, y + R + sw * 2 - i * sw); c.stroke(); });
  const sun = [700, H * 0.3 + (photo ? 0 : 20)], sr = 168;
  if (!photo) { c.fillStyle = '#e88b35'; c.beginPath(); c.arc(sun[0], sun[1], sr, 0, TAU); c.fill(); c.fillStyle = color; many(6, (i) => c.fillRect(sun[0] - sr - 4, sun[1] + 14 + i * 27, sr * 2 + 8, 4 + i * 3)); }
  p.mat('board', 0.7);
  p.back(100, 0.35);
  p.hinge(104, 14, 0.4);
  const ink = pale ? '#4a231a' : '#f8ecd2', tx = 470, w = 436;
  const b = p.title(l.name, face(400, RIGHTEOUS), [128, 50], w, H * 0.2, 1.02);
  const top = photo ? H * 0.065 : H * 0.49, low = top + b.height;
  p.ink(ink, (x) => { write(x, b, tx, top, '#000'); });
  if (photo) p.photo(photo, tx, low + 44, w - 6, y + 130 - low - 44, { edge: 14, deg: 1.5 });
};

const poket: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 1000, H);
  p.mat('grain', 0.7, 0.8);
  p.back(54, 0.5);
  p.hinge(58, 12, 0.35);
  if (photo) p.photo(photo, 190, H * 0.09, 610, H * 0.44, { sunk: true, round: 8 });
  else p.press((x) => around(x, 500, H * 0.3, () => compass(x, 130)), 1, 0.3);
  // A paper band around the book, which carries the name.
  const mid = 490, w = 730;
  const b = p.title(l.name, face(600, DISPLAY), [112, 50], w, H * 0.2, 1.08);
  const bh = Math.max(180, b.height + 112), top = Math.min(H * 0.6, H * 0.93 - bh), paper = '#efe6d3';
  p.lying((x) => x.rect(-20, top, 1040, bh), paper, 7, 0.55);
  p.piece((x) => x.rect(0, top, 1000, bh), paper, 'board', 0.8);
  c.fillStyle = '#c0553c';
  c.fillRect(0, top + 12, 1000, 8);
  c.fillRect(0, top + bh - 20, 1000, 8);
  c.save();
  c.beginPath();
  c.rect(0, top, 1000, bh);
  c.clip();
  p.back(54, 0.35);
  c.restore();
  p.ink('#26242a', (x) => { write(x, b, mid, top + (bh - b.height) / 2, '#000', 'center'); });
};

const perca: Skin['paint'] = ({ c, p, H, photo, color, ...l }) => {
  c.fillStyle = '#fdf8ee';
  c.fillRect(0, 0, 1000, H);
  c.save();
  c.fillStyle = color;
  c.globalAlpha = 0.5;
  for (let x = 0; x < 1000; x += 88) c.fillRect(x, 0, 44, H);
  for (let y = 0; y < H; y += 88) c.fillRect(0, y, 1000, 44);
  c.restore();
  p.mat('linen', 0.95, 0.9);
  const deep = shade(color, -0.45);
  p.piece((x) => x.rect(0, 0, 132, H), deep, 'linen', 0.9);
  p.back(132, 0.4);
  p.stitch((x) => { x.moveTo(112, 0); x.lineTo(112, H); }, '#fff6e6', 5);
  p.hinge(134, 10, 0.35);
  const mid = 566, w = 560;
  const b = p.title(l.name, face(400, RIGHTEOUS), [132, 54], w, H * 0.2, 1.04);
  const ph = photo ? H * 0.34 : 230, bh = b.height + ph + 124, top = (H - bh) / 2, bx = mid - w / 2 - 56, bw = w + 112;
  p.lying((x) => x.roundRect(bx, top, bw, bh, 60), '#fff9ec', 10, 0.4);
  p.piece((x) => x.roundRect(bx, top, bw, bh, 60), '#fff9ec', 'linen', 0.7);
  p.stitch((x) => x.roundRect(bx + 20, top + 20, bw - 40, bh - 40, 44), color, 6);
  if (photo) p.photo(photo, bx + 60, top + 60, bw - 120, ph - 20, { round: 30, edge: 6, paper: deep });
  else {
    // A heart of felt, sewn on, with two small ones beside it.
    const heart = (x: number, y: number, k: number, tone: string, deg: number) => {
      const path = (q: Ctx, z = k) => { q.moveTo(x, y + 62 * z); q.bezierCurveTo(x - 118 * z, y - 8 * z, x - 78 * z, y - 84 * z, x - 34 * z, y - 74 * z); q.bezierCurveTo(x - 12 * z, y - 69 * z, x - 2 * z, y - 52 * z, x, y - 42 * z); q.bezierCurveTo(x + 2 * z, y - 52 * z, x + 12 * z, y - 69 * z, x + 34 * z, y - 74 * z); q.bezierCurveTo(x + 78 * z, y - 84 * z, x + 118 * z, y - 8 * z, x, y + 62 * z); };
      c.save(); c.translate(x, y); c.rotate((deg * Math.PI) / 180); c.translate(-x, -y);
      p.lying(path, tone, 8, 0.35);
      p.piece(path, tone, 'board', 0.8);
      p.stitch((q) => path(q, k * 0.82), '#fff6e6', 4, [12, 9]);
      c.restore();
    };
    heart(mid, top + 160, 1.25, '#d9695f', 0); heart(mid - 176, top + 176, 0.6, color, -14); heart(mid + 176, top + 176, 0.6, '#e9b44c', 14);
  }
  const ty = top + ph + 54;
  p.ink(deep, (x) => { write(x, b, mid, ty, '#000', 'center'); }, 0.95);
};

const OS = [`700 40px Oswald`, `600 40px Oswald`], CI = ['600 40px Cinzel'], MO = ["600 40px 'Montserrat Variable'"], NE = ["500 40px 'Newsreader Variable'", "italic 500 40px 'Newsreader Variable'"], RI = ['400 40px Righteous'], CA = ['500 40px Caveat'];

export const SKINS: Record<string, Skin> = {
  kain: { name: t('Kain', 'Cloth'), color: '#1f3a63', mats: ['linen'], fonts: MO, bind: four(STEEL), paint: kain },
  kulit: { name: t('Kulit', 'Leather'), color: '#a5622f', mats: ['leather'], fonts: [...MO, ...NE], bind: four(BRASS), paint: kulit },
  klasik: { name: t('Klasik', 'Classic'), color: '#23523a', mats: ['linen'], fonts: CI, bind: four(BRASS), paint: klasik },
  spiral: { name: 'Spiral', color: '#c49a6c', mats: ['board', 'linen'], fonts: OS, bind: { holes: spread(16, 0.035, 0.965), tone: BLACK, thick: 0.0055, out: true }, paint: spiral },
  tali: { name: t('Ikat tali', 'String'), color: '#ddd3c0', mats: ['board'], fonts: MO, bind: four(CORD), paint: tali },
  jahit: { name: t('Jahit', 'Stitched'), color: '#aca397', mats: ['board'], fonts: [...OS, "700 40px 'Stardos Stencil'"], bind: { holes: spread(9, 0.08, 0.92), tone: CORD, thick: 0.007 }, paint: jahit },
  papan: { name: t('Papan', 'Board'), color: '#cbb592', mats: ['board', 'linen'], fonts: MO, bind: four(BLACK), paint: papan },
  neon: { name: 'Neon', color: '#24262b', mats: ['carbon', 'linen'], fonts: [...MO, '700 40px Orbitron'], bind: four(BLACK), paint: neon },
  batik: { name: 'Batik', color: '#7c1f33', mats: ['linen'], fonts: CI, bind: four(BRASS), paint: batik },
  bunga: { name: t('Bunga', 'Floral'), color: '#22382f', mats: ['linen'], fonts: [...MO, ...NE], bind: four(BRASS), paint: bunga },
  malam: { name: t('Malam', 'Night'), color: '#2d3f7a', mats: ['board', 'linen'], fonts: CI, bind: four(STEEL), paint: malam },
  kembara: { name: t('Kembara', 'Travel'), color: '#6a1f2c', mats: ['grain', 'linen'], fonts: [...CI, ...MO], bind: four(BRASS), paint: kembara },
  marmar: { name: t('Marmar', 'Marbled'), color: '#2f5d74', mats: ['marble', 'leather', 'board', 'linen'], fonts: [...CI, ...NE], bind: four(BRASS), paint: marmar },
  retro: { name: 'Retro', color: '#efdfbd', mats: ['board'], fonts: [...RI, ...MO], bind: four(STEEL), paint: retro },
  sekolah: { name: t('Sekolah', 'School'), color: '#1d1e22', mats: ['board', 'linen'], fonts: [...OS, ...CA], bind: four(STEEL), paint: sekolah },
  poket: { name: t('Poket', 'Pocket'), color: '#26282e', mats: ['grain', 'board'], fonts: MO, bind: four(STEEL), paint: poket },
  perca: { name: t('Perca', 'Patchwork'), color: '#8fb4d4', mats: ['linen', 'board'], fonts: [...RI, ...CA, ...MO], bind: four(CORD), paint: perca },
};
/** The skin of a book. A style from a newer version of the app counts as none. */
export const skinOf = (style?: string): Skin | undefined => (style && Object.hasOwn(SKINS, style) ? SKINS[style] : undefined);

/** The elastic around a book: its cover's colour, dark enough to stand out, or light on a black book. */
export function strapOf(cover: Pick<Cover, 'color' | 'style'>) {
  if (cover.style === 'jahit') return '#c9b394';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(cover.color.slice(i, i + 2), 16));
  const light = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
  return shade(cover.color, light < 0.18 ? 0.17 : light < 0.56 ? -0.5 : -0.66);
}

const photos = new Map<string, HTMLImageElement>();
const urlOf = (m?: Media) => (m ? src.full(m) : undefined);
/** Whether everything a cover needs is at hand, so that it can be drawn at once. */
export function skinReady(s: Skin, photo?: Media) {
  const url = urlOf(photo);
  return hasMats(s.mats) && s.fonts.every((f) => document.fonts.check(f)) && (!url || photos.has(url));
}
export async function loadSkin(s: Skin, photo?: Media) {
  const url = urlOf(photo);
  await Promise.all([loadMats(s.mats), ...s.fonts.map((f) => document.fonts.load(f).catch(() => {})), url && !photos.has(url) && (async () => {
    const img = (await loadPhoto(url)) ?? (await loadPhoto(src.thumb(photo!)));
    if (!img) return;
    if (photos.size > 11) photos.delete(photos.keys().next().value!);
    photos.set(url, img);
  })()]);
}

/** Draws a cover that is 1000 wide and `H` high. `deep` is for the 3D book. The only words on it are the book's name. */
export function paintSkin(c: Ctx, s: Skin, book: Pick<Book, 'name' | 'cover'>, H: number, deep = false) {
  const v = book.cover, page = H * 1.05 - 72, url = urlOf(v.photo);
  const p = new Pen(c, H, deep);
  c.save();
  c.lineJoin = 'round';
  c.imageSmoothingQuality = 'high';
  s.paint({
    c, p, H, deep, color: v.color, photo: url ? photos.get(url) : undefined,
    name: v.items.some((i) => i.type === 'text') ? '' : book.name,
    // The page of the 3D book is a little lower than its cover, and the holes have to meet.
    holes: s.bind.holes.map((f) => (f * page + 36) / 1.05),
  });
  p.light();
  c.restore();
}
