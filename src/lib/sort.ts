import { t } from './lang';
import type { Folder, Item } from './types';

export type Starter = Pick<Folder, 'id' | 'name' | 'face' | 'color'> & { names: [ms: string, en: string]; hosts: string[]; topics: string[] };
const f = (id: string, face: string, names: Starter['names'], color: string, hosts: string, topics: string): Starter => ({ id, face, name: t(...names), names, color, hosts: hosts.split(' ').filter(Boolean), topics: topics.split(',').filter(Boolean) });

/** Folders that appear by themselves the first time something fits them. */
export const STARTERS: Starter[] = [
  f('f-masak', '🍳', ['Resipi', 'Recipes'], '#ffb067', 'icookasia.com cookpad.com resepichenom.com azie-kitchen.blogspot.com', 'resipi,resepi,recipe,masak,masakan,kek,kuih,sambal,sup,ayam,cooking,baking,lauk,makanan,food'),
  f('f-iman', '🕌', ['Iman', 'Faith'], '#8fd3b6', 'quran.com islam.gov.my muftiwp.gov.my sunnah.com', 'quran,surah,doa,zikir,solat,hadis,hadith,ustaz,ustazah,ceramah,islam,masjid,ramadan,umrah,haji,selawat'),
  f('f-jalan', '🧭', ['Jalan-jalan', 'Travel'], '#6fc6c4', 'maps.google.com maps.app.goo.gl goo.gl airbnb.com agoda.com booking.com traveloka.com tripadvisor.com trip.com airasia.com waze.com klook.com', 'percutian,cuti,hotel,homestay,resort,travel,trip,pantai,pulau,itinerary,melancong,chalet,camping,hiking'),
  f('f-rumah', '🏡', ['Rumah', 'Home'], '#e8c08e', 'ikea.com pinterest.com pin.it mrdiy.com', 'rumah,dapur,bilik,deko,dekorasi,perabot,diy,hiasan,interior,kabinet,taman,pokok'),
  f('f-anak', '🧸', ['Anak', 'Kids'], '#ffc3a0', '', 'bayi,baby,anak,budak,parenting,lampin,pantang,kanak-kanak,tadika,vaksin,mainan'),
  f('f-sihat', '💪', ['Sihat', 'Health'], '#a5d977', 'myfitnesspal.com healthline.com', 'senaman,workout,exercise,gym,diet,kesihatan,kurus,yoga,health,klinik,ubat,kalori'),
  f('f-belajar', '💡', ['Belajar', 'Learning'], '#c9b6ff', 'coursera.org udemy.com github.com stackoverflow.com khanacademy.org w3schools.com', 'tutorial,belajar,kursus,course,tips,panduan,guide,nota,kelas,ilmu,learn'),
  f('f-beli', '🛍️', ['Nak beli', 'To buy'], '#ff9dbb', 'shopee.com.my shp.ee lazada.com.my s.lazada.com.my zalora.com.my carousell.com.my temu.com shein.com amazon.com uniqlo.com mudah.my', 'beli,harga,promosi,sale,diskaun,murah,voucher,unboxing'),
  f('f-duit', '💸', ['Duit dan kerja', 'Money and work'], '#9ad7a0', 'jobstreet.com linkedin.com indeed.com hiredly.com kwsp.gov.my hasil.gov.my asnb.com.my', 'pelaburan,simpanan,asb,saham,bisnes,business,kerja,jawatan,kosong,gaji,cukai,loan,insurans,takaful,resume'),
  f('f-lagu', '🎧', ['Lagu', 'Music'], '#8fb8ea', 'open.spotify.com spotify.link music.apple.com music.youtube.com soundcloud.com joox.com', 'lagu,song,lirik,lyrics,playlist,mv,nasyid,karaoke'),
  f('f-tonton', '🎬', ['Tontonan', 'To watch'], '#ff9a86', 'youtube.com youtu.be netflix.com vimeo.com tiktok.com vt.tiktok.com vm.tiktok.com dailymotion.com viu.com disneyplus.com hotstar.com', 'filem,movie,drama,trailer,episod,episode,anime'),
  f('f-baca', '📖', ['Bacaan', 'To read'], '#ffd98a', 'medium.com wikipedia.org astroawani.com hmetro.com.my bharian.com.my sinarharian.com.my thestar.com.my malaysiakini.com goodreads.com', 'artikel,berita,buku,novel,cerpen,blog,news,ebook'),
  f('f-sosial', '📱', ['Media sosial', 'Social media'], '#b7c4d6', 'instagram.com facebook.com fb.watch threads.net threads.com x.com twitter.com t.co reddit.com t.me', ''),
  f('f-gambar', '🖼️', ['Gambar', 'Photos'], '#9fdcf2', '', 'gambar,wallpaper,screenshot'),
  f('f-nota', '📝', ['Nota', 'Notes'], '#d9a0d6', '', ''),
  f('f-lain', '📌', ['Lain-lain', 'Other'], '#c8ccd2', '', ''),
];
export const REST = 'f-lain';

export const hostOf = (url?: string) => {
  try {
    return new URL(url!).hostname.replace(/^(www|m|mobile)\./, '').toLowerCase();
  } catch {
    return '';
  }
};
/** Places that hold every kind of thing, so the address alone says little. */
const MIXED = new Set(['youtube.com', 'youtu.be', 'tiktok.com', 'vt.tiktok.com', 'vm.tiktok.com', 'instagram.com', 'facebook.com', 'fb.watch', 'threads.net', 'threads.com', 'x.com', 'twitter.com', 't.co', 'reddit.com', 'pinterest.com', 'pin.it', 't.me', 'goo.gl', 'blogspot.com', 'medium.com']);
const DULL = new Set('yang untuk dengan dari pada dalam atau tak nak ini itu saya kami kita aku kau lagi ada boleh macam sangat paling the and for with from this that your you how what are video youtube tiktok instagram facebook official com www https http watch share'.split(' '));

const wordsOf = (t: string) => new Set((t.toLowerCase().match(/[\p{L}\p{N}-]+/gu) ?? []).filter((w) => w.length > 2 && !DULL.has(w)));
const textOf = (i: Pick<Item, 'title' | 'note' | 'url'>) => {
  let path = '';
  try {
    path = decodeURIComponent(new URL(i.url!).pathname).replace(/[/_+-]/g, ' ');
  } catch { /* A note or a photo has no address. */ }
  return `${i.title ?? ''} ${i.note ?? ''} ${path}`;
};
const within = (host: string, list: string[]) => list.some((h) => host === h || host.endsWith('.' + h));

/**
 * The folder an item belongs in. What the writer has moved by hand and the words they gave a folder count for more
 * than the ready-made rules, and the subject counts for more than the site.
 */
export function folderFor(item: Pick<Item, 'kind' | 'title' | 'note' | 'url'>, folders: Folder[], items: Item[], off: string[] = []): string {
  const host = hostOf(item.url);
  const text = textOf(item);
  const words = wordsOf(text);
  const flat = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}-]+/gu, ' ')} `;
  const score = new Map<string, number>();
  const add = (id: string, n: number) => n && score.set(id, (score.get(id) ?? 0) + n);
  for (const s of STARTERS) {
    if (off.includes(s.id)) continue;
    add(s.id, s.topics.filter((t) => words.has(t)).length * 3);
    if (host && within(host, s.hosts)) add(s.id, 2);
  }
  for (const d of folders) {
    for (const w of [...d.words, ...(STARTERS.some((s) => s.id === d.id) ? [] : [d.name])]) {
      const t = w.trim().toLowerCase();
      if (t && (flat.includes(` ${t} `) || (t.includes('.') && within(host, [t])))) add(d.id, 9);
    }
  }
  const known = new Set(folders.map((d) => d.id));
  const learned = new Map<string, number>();
  for (const i of items) {
    if (!i.placed || !known.has(i.folderId)) continue;
    const same = [...wordsOf(textOf(i))].filter((w) => words.has(w)).length;
    const n = Math.min(3, same) * 2 + (host && hostOf(i.url) === host ? (MIXED.has(host) ? 0.4 : 4) : 0);
    learned.set(i.folderId, Math.min(8, (learned.get(i.folderId) ?? 0) + n));
  }
  for (const [id, n] of learned) add(id, n);
  const best = [...score].sort((a, b) => b[1] - a[1])[0];
  if (best) return best[0];
  const plain = item.kind === 'photo' ? 'f-gambar' : item.kind === 'note' ? 'f-nota' : REST;
  return off.includes(plain) ? REST : plain;
}

const unescape = (t: string) => {
  const e: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return t.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => {
    const n = hex ? parseInt(hex, 16) : dec ? +dec : 0;
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : (e[name?.toLowerCase()] ?? all);
  });
};
/** Title and picture, as a page names them for sharing. */
export function readHead(html: string, base: string): { title?: string; image?: string } {
  const found: Record<string, string> = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const at = (n: string) => tag.match(new RegExp(`\\b${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))?.slice(1).find((x) => x !== undefined);
    const key = (at('property') ?? at('name'))?.toLowerCase();
    const value = at('content');
    if (key && value && !found[key]) found[key] = unescape(value).trim();
  }
  const title = found['og:title'] || found['twitter:title'] || unescape(html.match(/<title[^>]*>([^<]*)/i)?.[1] ?? '').trim();
  const pic = found['og:image:secure_url'] || found['og:image'] || found['twitter:image'];
  let image: string | undefined;
  try {
    if (pic) image = new URL(pic, base).href.replace(/^http:/, 'https:');
  } catch { /* An address that can't be read is no picture. */ }
  return { title: title.replace(/\s+/g, ' ').slice(0, 200) || undefined, image };
}

const OEMBED: [RegExp, string][] = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'https://www.youtube.com/oembed?format=json&url='],
  [/(^|\.)tiktok\.com$/, 'https://www.tiktok.com/oembed?url='],
  [/(^|\.)spotify\.com$/, 'https://open.spotify.com/oembed?url='],
];
/** Some sites answer with the title and picture alone, which is quicker and surer than their page. */
export const oembed = (url: string) => {
  const hit = OEMBED.find(([r]) => r.test(hostOf(url)));
  return hit && hit[1] + encodeURIComponent(url);
};
