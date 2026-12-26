import { t } from './lang';
import { src } from './native';
import type { Settings } from './types';

export interface Palette {
  id: string;
  name: string;
  /** Page, bars, card and raised colours, then the accent. The light accent is dark enough to read as text. */
  dark: [string, string, string, string, string];
  light: [string, string, string, string, string];
}

export const PALETTES: Palette[] = [
  { id: 'laut', name: t('Laut', 'Ocean'), dark: ['#15263a', '#101e2e', '#1d334b', '#274260', '#f2c979'], light: ['#f4ede0', '#e9dfcc', '#fffaf0', '#efe4cf', '#96651a'] },
  { id: 'hutan', name: t('Hutan', 'Forest'), dark: ['#13261f', '#0d1c17', '#1b3529', '#264739', '#a4dfb4'], light: ['#edf3ea', '#dde8d9', '#fbfdf8', '#dfeada', '#2c6e45'] },
  { id: 'kopi', name: t('Kopi', 'Coffee'), dark: ['#2a2018', '#1f1711', '#3a2d22', '#4c3c2e', '#ecbf90'], light: ['#f6ece0', '#eaddcb', '#fffaf3', '#efe0cc', '#87521f'] },
  { id: 'senja', name: t('Senja', 'Sunset'), dark: ['#2a1b38', '#1f132b', '#3a274c', '#4d3662', '#ffb59a'], light: ['#f6eef7', '#eadeee', '#fffbff', '#ecdff1', '#8a3f86'] },
  { id: 'ros', name: t('Ros', 'Rose'), dark: ['#331c26', '#26131b', '#472936', '#5c3947', '#ffb3c0'], light: ['#fbefef', '#f2dfe0', '#fffafa', '#f6e2e3', '#a63a52'] },
  { id: 'arang', name: t('Arang', 'Charcoal'), dark: ['#0c0d10', '#060709', '#191b20', '#272a31', '#ece6d8'], light: ['#f3f3f1', '#e6e6e3', '#ffffff', '#e8e8e5', '#4a4943'] },
];
export const paletteOf = (id?: string) => PALETTES.find((p) => p.id === id) ?? PALETTES[0];

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const lum = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** How strongly `page` must cover a photo so that words stay readable on its worst spot. */
export function cover(spots: Rgb[], page: string, dark: boolean) {
  const p = rgb(page);
  for (let a = 0; a < 0.95; a += 0.02) {
    const ok = spots.every((s) => {
      const l = lum(s.map((v, i) => v * (1 - a) + p[i] * a) as Rgb);
      return dark ? l <= 0.08 : l >= 0.62;
    });
    if (ok) return a;
  }
  return 0.95;
}

/** Draws the photo blurred and toned once, so the phone has nothing heavy to do while scrolling. */
async function paint(photo: string, blur: number, page: string, dark: boolean) {
  const img = new Image();
  img.src = photo;
  await img.decode();
  const w = 540, h = Math.round((w * innerHeight) / innerWidth);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const soft = 2 + blur * 40;
  // Drawn past the edges, or the blur would fade out there.
  const k = Math.max((w + soft * 4) / img.naturalWidth, (h + soft * 4) / img.naturalHeight);
  x.filter = `blur(${soft}px) saturate(1.25)`;
  x.drawImage(img, (w - img.naturalWidth * k) / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  x.filter = 'none';
  const wash = (color: string, a: number) => {
    x.globalAlpha = a;
    x.fillStyle = color;
    x.fillRect(0, 0, w, h);
  };
  // A little of the theme, then plain shade: more of the theme would turn warm photos to mud.
  wash(page, 0.25);
  const d = x.getImageData(0, 0, w, h).data;
  const spots: Rgb[] = [];
  for (let i = 0; i < d.length; i += 4 * 997) spots.push([d[i], d[i + 1], d[i + 2]]);
  const veil = dark ? '#000000' : page;
  wash(veil, cover(spots, veil, dark));
  return c.toDataURL('image/jpeg', 0.86);
}

let turn = 0;
export async function dress(s: Pick<Settings, 'palette' | 'wall' | 'font'>, dark: boolean) {
  const mine = ++turn;
  const root = document.documentElement;
  const [bg, deep, card, raise, accent] = paletteOf(s.palette)[dark ? 'dark' : 'light'];
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.font = s.font;
  const put = (o: Record<string, string>) => Object.entries(o).forEach(([k, v]) => root.style.setProperty(k, v));
  put({ '--bg': bg, '--solid': card, '--gold-deep': dark ? `color-mix(in srgb, ${accent}, #000 18%)` : accent, '--gold': dark ? accent : paletteOf(s.palette).dark[4] });
  const flat = () => {
    delete root.dataset.wall;
    put({ '--deep': deep, '--card': card, '--raise': raise });
  };
  if (!s.wall) return flat();
  try {
    const wall = await paint(src.thumb(s.wall.photo) && s.wall.blur > 0.25 ? src.thumb(s.wall.photo) : src.full(s.wall.photo), s.wall.blur, bg, dark);
    if (mine !== turn) return;
    root.dataset.wall = 'on';
    const glass = (c: string, a: number) => `color-mix(in srgb, ${c} ${a}%, transparent)`;
    put({ '--wall': `url(${wall})`, '--deep': glass(deep, 62), '--card': glass(card, 58), '--raise': glass(raise, 72) });
  } catch {
    if (mine === turn) flat();
  }
}
