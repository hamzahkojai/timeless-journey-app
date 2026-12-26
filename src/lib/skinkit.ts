import boardUrl from '../assets/skins/board.webp';
import carbonUrl from '../assets/skins/carbon.webp';
import grainUrl from '../assets/skins/grain.webp';
import leatherUrl from '../assets/skins/leather.webp';
import linenUrl from '../assets/skins/linen.webp';
import marbleUrl from '../assets/skins/marble.webp';
import { cover, fit, loadPhoto, write, type Block } from './card';

/** The tools a cover is made with: materials, foil, stamping, thread and metal. A cover is 1000 wide. */

export type Ctx = CanvasRenderingContext2D;
type Draw = (c: Ctx) => void;

const MATS = { board: boardUrl, carbon: carbonUrl, grain: grainUrl, leather: leatherUrl, linen: linenUrl, marble: marbleUrl };
export type Mat = keyof typeof MATS;
const loaded: Partial<Record<Mat, HTMLImageElement>> = {};
export const hasMats = (m: Mat[]) => m.every((x) => loaded[x]);
export const loadMats = (m: Mat[]) => Promise.all(m.map(async (x) => { loaded[x] ??= await loadPhoto(MATS[x]); }));

export const METALS = {
  gold: ['#8a6326', '#e9c877', '#b98d42', '#f7e3a4', '#a87c35', '#e6c274'],
  silver: ['#8f959c', '#eef1f4', '#aeb4bb', '#fbfcfd', '#9aa1a9', '#dde2e7'],
  /** For covers so light that gold would be lost. */
  bronze: ['#4a3216', '#7a5629', '#5a3e1c', '#94703c', '#442e14', '#6e4d24'],
  brass: ['#5d4a22', '#c9a95c', '#8a6d33', '#e4cd8c', '#6d5426', '#b3924a'],
};
export type Metal = keyof typeof METALS;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** A colour made darker (below 0) or lighter. */
export const shade = (hex: string, by: number) => '#' + rgb(hex).map((v) => Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by).toString(16).padStart(2, '0')).join('');
export const isPale = (hex: string) => { const [r, g, b] = rgb(hex); return (0.3 * r + 0.59 * g + 0.11 * b) / 255 > 0.56; };

const scratch: HTMLCanvasElement[] = [];

export class Pen {
  constructor(readonly c: Ctx, readonly H: number, readonly deep: boolean) {}

  /** `draw`, alone on a clean sheet as large as the cover. */
  private sheet(n: number, draw?: Draw) {
    const from = this.c.canvas, s = (scratch[n] ??= document.createElement('canvas'));
    s.width = from.width;
    s.height = from.height;
    const c = s.getContext('2d')!;
    c.setTransform(this.c.getTransform());
    c.fillStyle = c.strokeStyle = '#000';
    c.lineJoin = c.lineCap = 'round';
    draw?.(c);
    return s;
  }
  private put(s: HTMLCanvasElement, dx: number, dy: number, alpha = 1) {
    const { c } = this, k = c.getTransform().a;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = alpha;
    c.drawImage(s, dx * k, dy * k);
    c.restore();
  }
  private dyed(s: HTMLCanvasElement, fill: string | CanvasGradient, then?: Draw) {
    return this.sheet(1, (c) => {
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(s, 0, 0);
      c.restore();
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = fill;
      c.fillRect(-200, -200, 1400, this.H + 400);
      c.globalCompositeOperation = 'source-atop';
      then?.(c);
    });
  }

  /** Lays a material over what is there. The part it covers is the clip. */
  mat(m: Mat, strength = 1, scale = 1, c = this.c) {
    const img = loaded[m];
    if (!img) return;
    const p = c.createPattern(img, 'repeat')!;
    p.setTransform(new DOMMatrix().scale(scale));
    const was = c.globalCompositeOperation;
    if (m !== 'marble' && was === 'source-over') c.globalCompositeOperation = 'hard-light';
    c.globalAlpha = strength;
    c.fillStyle = p;
    c.fillRect(0, 0, 1000, this.H);
    c.globalAlpha = 1;
    c.globalCompositeOperation = was;
  }
  /** A piece of material in its own shape. */
  piece(path: Draw, color: string, m?: Mat, strength = 1, scale = 1) {
    const { c } = this;
    c.save();
    c.beginPath();
    path(c);
    c.clip();
    c.fillStyle = color;
    c.fillRect(0, 0, 1000, this.H);
    if (m) this.mat(m, strength, scale);
    c.restore();
  }
  /** The soft shadow of something that lies on the cover. Draws the shape too, in `color`. */
  lying(path: Draw, color: string, high = 10, dark = 0.45) {
    const { c } = this, k = c.getTransform().a;
    c.save();
    c.shadowColor = `rgba(0,0,0,${dark})`;
    c.shadowBlur = high * 1.4 * k;
    c.shadowOffsetX = high * 0.35 * k;
    c.shadowOffsetY = high * 0.6 * k;
    c.fillStyle = color;
    c.beginPath();
    path(c);
    c.fill();
    c.restore();
  }

  foil(metal: Metal, draw: Draw) {
    const { c, H } = this;
    const s = this.sheet(0, draw);
    this.put(this.dyed(s, '#000'), 1.6, 2.4, 0.42);
    const g = c.createLinearGradient(0, 0, 1000, H * 0.8), tones = METALS[metal];
    for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, tones[(i * 5) % tones.length]);
    this.put(this.dyed(s, g, (x) => { x.globalCompositeOperation = 'source-atop'; this.mat('linen', 0.22, 0.8, x); }), 0, 0);
  }
  /** Pressed into the cover. A negative `depth` stands out instead. */
  press(draw: Draw, depth = 1, tone = 0.24) {
    const d = 2.2 * Math.max(0.6, Math.abs(depth)) * Math.sign(depth);
    const s = this.sheet(0, draw);
    /** The shape without its own copy a little further on: only an edge is left. */
    const rim = (color: string, by: number) => this.dyed(s, color, (x) => {
      const k = x.getTransform().a;
      x.globalCompositeOperation = 'destination-out';
      x.setTransform(1, 0, 0, 1, by * k, by * k);
      x.drawImage(s, 0, 0);
    });
    this.put(rim('#fff', -d), d, d, 0.42);
    if (depth < 0) this.put(rim('#000', d), -d * 0.4, -d * 0.4, 0.5);
    if (tone) this.put(this.dyed(s, '#000'), 0, 0, tone);
    if (depth > 0) this.put(rim('#000', d), 0, 0, 0.5);
  }
  /** Printed with ink, which lets a little of the material through. */
  ink(color: string, draw: Draw, alpha = 0.92, worn = 0) {
    const s = this.sheet(0, draw);
    this.put(this.dyed(s, color, worn ? (x) => {
      // Old type leaves specks without ink.
      x.globalCompositeOperation = 'destination-out';
      let a = 9;
      for (let i = 0; i < 2600 * worn; i++) {
        a = (a * 16807) % 2147483647;
        const px = (a % 1000), py = ((a >> 10) % 1000) * this.H / 1000, near = Math.sin(px / 60 + 2) * Math.cos(py / 45);
        if (near < 0.1) continue;
        x.fillRect(px, py, 1 + (a % 5), 1 + (a % 4));
      }
    } : undefined), 0, 0, alpha);
  }

  /** A title that fills its place: as large as its longest word allows. */
  title(text: string, font: (px: number) => string, [most, least]: [number, number], w: number, h: number, lead = 1.06): Block {
    const { c } = this;
    c.font = font(100);
    const widest = Math.max(1, ...text.split(/\s+/).map((x) => c.measureText(x).width));
    // One very long word may go smaller than the rest would, before it is broken.
    const px = Math.max(least * 0.55, Math.min(most, Math.floor((w / widest) * 99)));
    return fit(c, text, font, [px, Math.min(px, least)], w, h, lead);
  }
  photo(img: HTMLImageElement, x: number, y: number, w: number, h: number, how: { deg?: number; edge?: number; paper?: string; sunk?: boolean; round?: number } = {}) {
    const { c } = this, e = how.edge ?? 0;
    c.save();
    c.translate(x + w / 2, y + h / 2);
    c.rotate(((how.deg ?? 0) * Math.PI) / 180);
    c.translate(-w / 2, -h / 2);
    if (!how.sunk) this.lying((p) => p.roundRect(-e, -e, w + e * 2, h + e * 2, (how.round ?? 0) + e * 0.3), how.paper ?? '#fffdf6', 12, 0.5);
    c.beginPath();
    c.roundRect(0, 0, w, h, how.round ?? 0);
    c.save();
    c.clip();
    cover(c, img, 0, 0, w, h);
    if (how.sunk) {
      const k = c.getTransform().a;
      c.shadowColor = '#000c';
      c.shadowBlur = 16 * k;
      c.shadowOffsetX = c.shadowOffsetY = 5 * k;
      c.lineWidth = 14;
      c.strokeStyle = '#000';
      c.beginPath();
      c.roundRect(-8, -8, w + 16, h + 16, how.round ?? 0);
      c.stroke();
    }
    c.restore();
    if (how.sunk) { c.lineWidth = 2.5; c.strokeStyle = '#fff5'; c.beginPath(); c.roundRect(-1, -1, w + 2, h + 2, how.round ?? 0); c.stroke(); }
    c.restore();
  }

  /** Where the cover folds: a rounded back, then a groove at `x`. */
  hinge(x: number, w = 26, dark = 0.34) {
    const { c, H } = this;
    const g = c.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.24, 'rgba(255,255,255,.14)');
    g.addColorStop(0.5, `rgba(0,0,0,${dark})`);
    g.addColorStop(0.64, `rgba(0,0,0,${dark * 0.5})`);
    g.addColorStop(0.76, 'rgba(255,255,255,.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(x - w, 0, w * 2, H);
  }
  back(w: number, dark = 0.42) {
    const { c, H } = this, g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, `rgba(0,0,0,${dark})`);
    g.addColorStop(0.34, 'rgba(255,255,255,.13)');
    g.addColorStop(0.62, 'rgba(255,255,255,.04)');
    g.addColorStop(1, 'rgba(0,0,0,.05)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, H);
  }
  /** The light in the room, and the edge of the board. */
  light(much = 1, round = 0) {
    const { c, H } = this;
    const g = c.createLinearGradient(0, 0, 1000, H);
    g.addColorStop(0, `rgba(255,255,255,${0.13 * much})`);
    g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${0.2 * much})`);
    c.fillStyle = g;
    c.fillRect(0, 0, 1000, H);
    c.lineWidth = 5;
    c.strokeStyle = 'rgba(255,255,255,.2)';
    c.beginPath();
    c.roundRect(2, 2, 996, H - 4, round);
    c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.28)';
    c.beginPath();
    c.moveTo(998, 10);
    c.lineTo(998, H - 2);
    c.lineTo(0, H - 2);
    c.stroke();
  }

  stitch(path: Draw, color: string, w = 5, dash = [17, 11]) {
    const { c } = this;
    c.save();
    c.lineCap = 'round';
    c.setLineDash(dash);
    for (const [d, s, lw] of [[2.5, 'rgba(0,0,0,.5)', w + 2], [0, color, w], [-1, 'rgba(255,255,255,.35)', w * 0.3]] as const) {
      c.strokeStyle = s;
      c.lineWidth = lw;
      c.save();
      c.translate(d, d);
      c.beginPath();
      path(c);
      c.stroke();
      c.restore();
    }
    c.restore();
  }
  /** A twisted thread between two points. */
  twine(x0: number, y0: number, x1: number, y1: number, w: number, color: string) {
    const { c } = this, len = Math.hypot(x1 - x0, y1 - y0);
    c.save();
    c.translate(x0, y0);
    c.rotate(Math.atan2(y1 - y0, x1 - x0));
    this.lying((p) => p.roundRect(0, -w / 2, len, w, w / 2), color, 5, 0.6);
    c.beginPath();
    c.roundRect(0, -w / 2, len, w, w / 2);
    c.clip();
    c.lineWidth = w * 0.16;
    for (let i = -w; i < len + w; i += w * 0.62) {
      c.strokeStyle = 'rgba(0,0,0,.34)';
      c.beginPath();
      c.moveTo(i, w / 2);
      c.quadraticCurveTo(i + w * 0.35, 0, i + w * 0.9, -w / 2);
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.3)';
      c.beginPath();
      c.moveTo(i + w * 0.26, w / 2);
      c.quadraticCurveTo(i + w * 0.61, 0, i + w * 1.16, -w / 2);
      c.stroke();
    }
    c.restore();
  }
  hole(x: number, y: number, r: number) {
    const { c } = this;
    c.fillStyle = 'rgba(255,255,255,.4)';
    c.beginPath();
    c.arc(x + 1.5, y + 2, r + 1.5, 0, 7);
    c.fill();
    c.fillStyle = '#120e0c';
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  /** A round piece of metal, such as a stud. With `slot`, it is a screw. */
  stud(x: number, y: number, r: number, metal: Metal | 'iron', slot?: 'line' | 'hex') {
    const { c } = this;
    const t = metal === 'iron' ? ['#7b7f86', '#3a3d43', '#17181b'] : [METALS[metal][3], METALS[metal][1], METALS[metal][0]];
    this.lying((p) => p.arc(x, y, r, 0, 7), t[2], 7, 0.65);
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
    g.addColorStop(0, t[0]);
    g.addColorStop(0.55, t[1]);
    g.addColorStop(1, t[2]);
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
    c.fillStyle = c.strokeStyle = 'rgba(0,0,0,.6)';
    c.lineWidth = r * 0.16;
    c.beginPath();
    if (slot === 'line') { c.moveTo(x - r * 0.92, y); c.lineTo(x + r * 0.92, y); c.stroke(); }
    if (slot === 'hex') { for (let i = 0; i < 6; i++) c.lineTo(x + Math.cos(i * 1.0472) * r * 0.42, y + Math.sin(i * 1.0472) * r * 0.42); c.fill(); }
  }
  eyelet(x: number, y: number, r: number) {
    const { c } = this;
    this.stud(x, y, r, 'silver');
    c.strokeStyle = 'rgba(0,0,0,.45)';
    c.lineWidth = r * 0.12;
    c.beginPath();
    c.arc(x, y, r * 0.8, 0, 7);
    c.stroke();
    c.fillStyle = '#0c0c0e';
    c.beginPath();
    c.arc(x, y, r * 0.54, 0, 7);
    c.fill();
  }
}

export { write };
