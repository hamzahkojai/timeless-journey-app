import { lang, t } from './lang';
/** Stickers drawn for this app. Each is drawn on a 100 × 100 board and gets a white die-cut edge. */
const G = '#f2c979', C = '#d9775a', B = '#4c80c4', N = '#1f3a56', W = '#fff8ea', L = '#5f9a6b', P = '#e58fa8';

export const ART: Record<string, string> = {
  sun: `<g stroke="${G}" stroke-width="7" stroke-linecap="round"><path d="M50 10v9M50 81v9M10 50h9M81 50h9M22 22l6 6M72 72l6 6M22 78l6-6M72 28l6-6"/></g><circle cx="50" cy="50" r="24" fill="${W}" stroke="${G}" stroke-width="7"/><path d="M50 36v14l9 8" fill="none" stroke="${C}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  compass: `<circle cx="50" cy="50" r="36" fill="${N}"/><circle cx="50" cy="50" r="29" fill="${W}"/><path d="M68 32 56 56 44 44Z" fill="${C}"/><path d="M32 68 44 44 56 56Z" fill="${B}"/><circle cx="50" cy="50" r="4.5" fill="${G}"/>`,
  quill: `<path d="M84 12C52 16 34 36 30 66l8 4C66 64 82 44 84 12Z" fill="${G}"/><path d="M76 22 24 82" stroke="${N}" stroke-width="4" stroke-linecap="round"/><path d="M30 66l8 5-14 15Z" fill="${C}"/>`,
  loop: `<path d="M50 50C38 30 14 30 14 50s24 20 36 0 36-20 36 0-24 20-36 0Z" fill="none" stroke="${B}" stroke-width="12"/><path d="M50 50c12-20 36-20 36 0s-24 20-36 0" fill="none" stroke="${C}" stroke-width="12" stroke-linecap="round"/>`,
  book: `<path d="M12 26c16-4 30-2 38 6 8-8 22-10 38-6v50c-16-4-30-2-38 6-8-8-22-10-38-6Z" fill="${C}"/><path d="M18 22c14-3 25-1 32 7 7-8 18-10 32-7v48c-14-3-25-1-32 6-7-7-18-9-32-6Z" fill="${W}"/><path d="M50 29v47M27 36c6-1 11 0 15 2M27 47c6-1 11 0 15 2M73 36c-6-1-11 0-15 2M73 47c-6-1-11 0-15 2" stroke="#cdbb98" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  wau: `<path d="M50 8C66 22 88 26 92 40 76 42 64 44 58 54H42C36 44 24 42 8 40 12 26 34 22 50 8Z" fill="${C}"/><path d="M46 52h8l-2 14h-4Z" fill="${N}"/><path d="M26 74c2-10 14-10 24-4 10-6 22-6 24 4-8 10-18 14-24 8-6 6-16 2-24-8Z" fill="${G}"/><circle cx="50" cy="32" r="8" fill="${G}"/><path d="M28 34c4-3 8-3 11 0M72 34c-4-3-8-3-11 0" stroke="${W}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
  bunga: `<g fill="${C}"><ellipse cx="50" cy="26" rx="15" ry="19"/><ellipse cx="50" cy="26" rx="15" ry="19" transform="rotate(72 50 50)"/><ellipse cx="50" cy="26" rx="15" ry="19" transform="rotate(144 50 50)"/><ellipse cx="50" cy="26" rx="15" ry="19" transform="rotate(216 50 50)"/><ellipse cx="50" cy="26" rx="15" ry="19" transform="rotate(288 50 50)"/></g><circle cx="50" cy="50" r="9" fill="#8f3a28"/><path d="M50 50 72 24" stroke="${G}" stroke-width="5" stroke-linecap="round"/><g fill="${G}"><circle cx="73" cy="23" r="4"/><circle cx="66" cy="24" r="3"/><circle cx="73" cy="31" r="3"/></g>`,
  teh: `<path d="M26 30h46l-5 52a6 6 0 0 1-6 5H37a6 6 0 0 1-6-5Z" fill="#c98a55"/><path d="M26 30h46l-1.500 15H27.500Z" fill="${W}"/><path d="M70 42h9a10 10 0 0 1 0 22H68" fill="none" stroke="#a86d3d" stroke-width="6"/><g fill="${W}"><circle cx="34" cy="28" r="7"/><circle cx="46" cy="24" r="8"/><circle cx="60" cy="27" r="8"/></g>`,
  ketupat: `<path d="M50 12 86 48 50 84 14 48Z" fill="${L}"/><path d="M38 24 74 60M26 36 62 72M62 24 26 60M74 36 38 72" stroke="#c4dba0" stroke-width="7"/><path d="M50 84c-2 8-10 6-12 12M50 84c2 8 10 6 12 12" stroke="${L}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  daun: `<path d="M50 90C16 74 10 38 30 14c2 8 6 10 10 12 2-8 6-14 14-18 0 9 4 13 9 15 4-4 9-5 15-4C92 48 84 78 50 90Z" fill="${L}"/><path d="M52 88C50 62 50 42 54 22M51 66 32 50M51 66l22-16M51 48 37 36M52 48l16-13" stroke="#c4dba0" stroke-width="3.500" fill="none" stroke-linecap="round"/>`,
  bulan: `<path d="M62 12A40 40 0 1 0 88 66 33 33 0 0 1 62 12Z" fill="${G}"/><path d="m74 22 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="${W}"/>`,
  hujan: `<path d="M28 58a17 17 0 0 1 1-34 22 22 0 0 1 42 4 15 15 0 0 1 1 30Z" fill="${W}"/><path d="M32 70l-5 14M50 70l-5 14M68 70l-5 14" stroke="${B}" stroke-width="6" stroke-linecap="round"/>`,
  kapal: `<path d="M8 48 92 12 70 84 46 62Z" fill="${W}"/><path d="M92 12 46 62l-2 22 12-14Z" fill="${B}"/><path d="M8 48 92 12 46 62Z" fill="#dfe8f2"/>`,
  kamera: `<path d="M36 22h28l6 10h14a6 6 0 0 1 6 6v38a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V38a6 6 0 0 1 6-6h14Z" fill="${N}"/><path d="M10 46h80v14H10Z" fill="${C}"/><circle cx="50" cy="55" r="20" fill="${W}"/><circle cx="50" cy="55" r="13" fill="${B}"/><circle cx="45" cy="50" r="4" fill="${W}"/>`,
  hati: `<path d="M50 86C10 58 8 36 18 24c10-11 25-7 32 6 7-13 22-17 32-6 10 12 8 34-32 62Z" fill="${C}"/><path d="M24 38c0-6 4-10 9-10" stroke="${W}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  bintang: `<path d="m50 8 12 27 29 3-22 20 6 29-25-15-25 15 6-29L9 38l29-3Z" fill="${G}" stroke-linejoin="round"/><path d="M42 46v4M58 46v4M42 60c4 5 12 5 16 0" stroke="${N}" stroke-width="4.500" fill="none" stroke-linecap="round"/>`,
  kek: `<path d="M16 54h68v26a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6Z" fill="${P}"/><path d="M16 54c0-8 5-10 10-10h48c5 0 10 2 10 10 0 10-11 10-11.500 2-1 9-11 9-11.500 0-1 9-11 9-11.500 0-1 9-11 9-11.500 0-1 9-11.500 8-11.500-2-.5 8-11 9-11 0Z" fill="${W}"/><path d="M50 44V26" stroke="${B}" stroke-width="6"/><path d="M50 8c7 8 6 15 0 16-6-1-7-8 0-16Z" fill="${G}"/>`,
  kaki: `<g fill="${N}"><path d="M28 34c12-1 15 10 13 20s-3 14-1 20c1 8-14 10-16 1-2-12-9-39 4-41Z"/><circle cx="24" cy="24" r="5"/><circle cx="33" cy="21" r="5"/><circle cx="41" cy="25" r="4"/><path d="M70 24c13 2 6 29 4 41-2 9-17 7-16-1 2-6 1-10-1-20s1-21 13-20Z"/><circle cx="57" cy="15" r="4"/><circle cx="65" cy="11" r="5"/><circle cx="74" cy="14" r="5"/></g>`,
  tape: `<path d="m6 40 82-16 6 32-82 16Z" fill="${G}" opacity=".88"/><path d="m16 42 70-14M20 62l70-14" stroke="${W}" stroke-width="3" stroke-dasharray="2 7"/>`,
  tiket: `<path d="M8 30h84v13a7 7 0 0 0 0 14v13H8V57a7 7 0 0 0 0-14Z" fill="${B}"/><path d="M68 34v34" stroke="${W}" stroke-width="3" stroke-dasharray="4 5"/><path d="m36 38 4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1Z" fill="${W}"/>`,
};

const tape = (a: string, marks: string) => `<path d="M4 38h92l-4 6 4 6-4 6 4 6H4l4-6-4-6 4-6Z" fill="${a}"/>${marks}`;
const row = (n: number, f: (x: number) => string) => Array.from({ length: n }, (_, i) => f(14 + i * 12)).join('');
Object.assign(ART, {
  pitaTitik: tape(P, row(7, (x) => `<circle cx="${x}" cy="${x % 24 > 12 ? 45 : 55}" r="3" fill="${W}"/>`)),
  pitaJalur: tape(B, row(7, (x) => `<path d="m${x} 60 8-20" stroke="${W}" stroke-width="3.5"/>`)),
  pitaDaun: tape('#cfe3b8', row(6, (x) => `<path d="M${x} 56c0-8 4-11 9-12 0 8-3 12-9 12Z" fill="${L}"/>`)),
  nota: `<path d="M14 12h72v54L66 86H14Z" fill="#ffe08a"/><path d="M86 66 66 86V66Z" fill="#e3b750"/><path d="M26 32h46M26 45h46M26 58h28" stroke="#c39a3c" stroke-width="3.5" stroke-linecap="round"/><path d="M36 6h28v12H36Z" fill="${P}"/>`,
  klip: `<path d="M62 24v44a14 14 0 0 1-28 0V26a10 10 0 0 1 20 0v40a5 5 0 0 1-10 0V32" fill="none" stroke="${B}" stroke-width="6" stroke-linecap="round"/>`,
  setem: `<circle cx="50" cy="50" r="34" fill="none" stroke="${C}" stroke-width="4"/><circle cx="50" cy="50" r="24" fill="none" stroke="${C}" stroke-width="2.5"/><path d="m50 34 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z" fill="${C}"/>`,
});

/** Words on a badge, for the days a picture is not enough. */
const WORDS_MS = ['Alhamdulillah', 'Syukur', 'Rindu', 'Sayang', 'Best gila', 'Cuti-cuti', 'OTW', 'Hari jadi', 'Keluarga', 'Lepak', 'Sedapnya', 'Penat', 'Kerja', 'Terbaik', 'Detik ni', 'Semangat'];
const WORDS_EN = ['Alhamdulillah', 'Grateful', 'Miss you', 'Love', 'So good', 'Holiday', 'OTW', 'Birthday', 'Family', 'Chilling', 'Delicious', 'Tired', 'Work', 'The best', 'This moment', 'Let\'s go'];
export const WORDS = lang() === 'en' ? WORDS_EN : WORDS_MS;
// A page keeps its sticker in the language it was made in, so both sets are always here.
new Set([...WORDS_MS, ...WORDS_EN]).forEach((word) => {
  const i = (WORDS_MS.includes(word) ? WORDS_MS : WORDS_EN).indexOf(word);
  const [bg, ink] = [[C, W], [N, G], [G, N], [P, N], [L, W], [B, W]][i % 6];
  const w = 92, size = word.length > 9 ? 10.5 : Math.min(23, 120 / word.length);
  const shape = [
    `<path d="M4 34h92v32H4Z" fill="${bg}"/>`,
    `<path d="M20 33h60a17 17 0 0 1 0 34H20a17 17 0 0 1 0-34Z" fill="${bg}"/>`,
    `<path d="M4 34h92l-8 16 8 16H4l8-16Z" fill="${bg}"/>`,
    `<path d="M14 30h72a10 10 0 0 1 10 10v18a10 10 0 0 1-10 10H40L26 80V68H14A10 10 0 0 1 4 58V40a10 10 0 0 1 10-10Z" fill="${bg}"/>`,
  ][i % 4];
  ART[`kata-${word}`] = `${shape}<text x="50" y="${50 + size * 0.36}" font-family="Montserrat Variable, sans-serif" font-weight="800" font-size="${size}" text-anchor="middle" fill="${ink}"${word.length > 9 ? ` textLength="${w - 14}" lengthAdjust="spacingAndGlyphs"` : ''}>${word}</text>`;
});

const cache = new Map<string, string>();
export function artSvg(id: string): string {
  const kept = cache.get(id);
  if (kept) return kept;
  const body = ART[id] ?? '';
  const edge = body.replace(/(fill|stroke)="#[0-9a-f]{3,6}"/gi, '$1="#fff"');
  const svg = `<svg viewBox="${id.startsWith('kata-') ? '-6 20 112 68' : '-6 -6 112 112'}" width="100%" style="display:block" aria-hidden="true"><g stroke="#fff" stroke-width="9" stroke-linejoin="round">${edge.replace(/<path d="([^"]+)" fill="none"/g, '<path d="$1" fill="none"')}</g>${body}</svg>`;
  cache.set(id, svg);
  return svg;
}

export const COLORS = ['#b9583f', '#2c5c93', '#1f3a56', '#2f6f6a', '#6a4c93', '#a8445a', '#c98a2b', '#5b6b4a', '#3a3a44', '#d8c3a0'];

/** Cover patterns, drawn in gold foil on a 148 × 200 board. */
const foil = `fill="none" stroke="#f2c979" stroke-width="1.300" stroke-linecap="round"`;
const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
export const PATTERNS: Record<string, { name: string; svg: string }> = {
  plain: { name: t('Kosong', 'Plain'), svg: '' },
  compass: {
    name: t('Kompas', 'Compass'),
    svg: `<g ${foil}><circle cx="78" cy="76" r="40"/><circle cx="78" cy="76" r="35"/>${many(24, (i) => `<path d="M78 41v${i % 6 ? 4 : 9}" transform="rotate(${i * 15} 78 76)"/>`)}<path d="M98 48 84 82 58 104 72 70Z"/><path d="m72 70 12 12"/><path d="M14 8h126v184H14Z"/></g>`,
  },
  waves: { name: t('Ombak', 'Waves'), svg: `<g ${foil}>${many(15, (i) => `<path d="M0 ${64 + i * 10}q18.500-13 37 0t37 0 37 0 37 0"/>`)}<circle cx="104" cy="34" r="15"/></g>` },
  stars: {
    name: t('Bintang', 'Stars'),
    svg: `<g ${foil}>${many(34, (i) => {
      const [x, y, r] = [16 + ((i * 53) % 122), 10 + ((i * 37) % 182), 1.5 + ((i * 7) % 4)];
      return `<path d="M${x} ${y - r}v${2 * r}M${x - r} ${y}h${2 * r}"/>`;
    })}<path d="M88 62a25 25 0 1 0 17 42 21 21 0 0 1-17-42Z"/></g>`,
  },
  arches: { name: t('Gerbang', 'Arches'), svg: `<g ${foil}>${many(6, (i) => `<path d="M${26 + i * 8} 192V${92}a${52 - i * 8} ${62 - i * 8} 0 0 1 ${104 - i * 16} 0V192"/>`)}</g>` },
  grid: { name: t('Anyaman', 'Weave'), svg: `<g ${foil}>${many(9, (i) => many(12, (k) => `<path d="${(i + k) % 2 ? `M${14 + i * 15} ${10 + k * 16}h11M${14 + i * 15} ${15 + k * 16}h11` : `M${17 + i * 15} ${7 + k * 16}v11M${22 + i * 15} ${7 + k * 16}v11`}"/>`))}</g>` },
};
