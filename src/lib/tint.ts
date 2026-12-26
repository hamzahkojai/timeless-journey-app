import { useEffect, useState } from 'react';

const LABELS = ['#b9583f', '#2c5c93', '#4b7a5a', '#8a5a9c', '#c08a35', '#35707a', '#a8455c', '#5a5f8f'];
export const labelColor = (name: string) => {
  let n = 0;
  for (const c of name) n = (n * 31 + c.codePointAt(0)!) >>> 0;
  return LABELS[n % LABELS.length];
};

/** The colour that stands out most in some pixels (RGBA), kept away from black and white so a record still shows on its shelf. */
export function strongest(px: ArrayLike<number>): string {
  // Pixels that look alike are counted together, so one bright dot doesn't decide.
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const id = ((r >> 6) << 4) | ((g >> 6) << 2) | (b >> 6);
    const max = Math.max(r, g, b);
    const n = 0.12 + ((max - Math.min(r, g, b)) / (max || 1)) * (max / 255);
    const bin = bins.get(id) ?? { n: 0, r: 0, g: 0, b: 0 };
    bins.set(id, { n: bin.n + n, r: bin.r + r * n, g: bin.g + g * n, b: bin.b + b * n });
  }
  const top = [...bins.values()].sort((a, b) => b.n - a.n)[0];
  if (!top) return LABELS[0];
  let rgb = [top.r / top.n, top.g / top.n, top.b / top.n];
  const light = lightness(rgb);
  if (light > 0.86) rgb = rgb.map((v) => (v * 0.86) / light);
  if (light < 0.16) rgb = rgb.map((v) => v + (0.16 - light) * 255);
  return '#' + rgb.map((v) => Math.min(255, Math.round(v)).toString(16).padStart(2, '0')).join('');
}
const lightness = ([r, g, b]: number[]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
/** Words that can be read on `color`. */
export const inkOn = (color: string) => (lightness([1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))) > 0.58 ? '#1a2434' : '#fff8ea');

const known = new Map<string, Promise<string>>();
const read = (url: string, spare: string) =>
  new Promise<string>((ok) => {
    const img = new Image();
    // Covers from iTunes come from another site, and can only be read when asked for this way.
    img.crossOrigin = 'anonymous';
    img.onerror = () => ok(spare);
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 24;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, 24, 24);
        ok(strongest(g.getImageData(0, 0, 24, 24).data));
      } catch {
        ok(spare);
      }
    };
    img.src = url;
  });

/** The colour of a cover. A song without one, or whose cover can't be read, gets a colour from its name. */
export function useTint(url: string, name: string) {
  const spare = labelColor(name);
  const [color, setColor] = useState(spare);
  useEffect(() => {
    if (!url) return setColor(spare);
    let off = false;
    if (!known.has(url)) known.set(url, read(url, spare));
    void known.get(url)!.then((c) => !off && setColor(c));
    return () => { off = true; };
  }, [url, spare]);
  return color;
}
