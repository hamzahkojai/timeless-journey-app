import { t } from './lang';
import type { Entry, First } from './types';

const ALL: { title: string; own?: boolean; list: [face: string, ms: string, en: string][] }[] = [
  { title: t('Bayi', 'Baby'), list: [
    ['😊', 'Senyuman pertama', 'First smile'], ['😂', 'Gelak pertama', 'First laugh'], ['🌙', 'Tidur sampai pagi', 'Slept through the night'],
    ['🔄', 'Meniarap sendiri', 'Rolled over'], ['🪑', 'Duduk sendiri', 'Sat up alone'], ['🐾', 'Merangkak', 'Crawled'],
    ['🦷', 'Gigi pertama', 'First tooth'], ['🥣', 'Makan pertama', 'First solid food'], ['🧍', 'Berdiri sendiri', 'Stood up alone'],
    ['👣', 'Langkah pertama', 'First steps'], ['💬', 'Perkataan pertama', 'First word'], ['✂️', 'Gunting rambut pertama', 'First haircut'],
  ] },
  { title: t('Makin besar', 'Growing up'), list: [
    ['🎂', 'Hari jadi pertama', 'First birthday'], ['🌙', 'Raya pertama', 'First Raya'], ['🏖️', 'Kali pertama ke pantai', 'First time at the beach'],
    ['🏊', 'Berenang sendiri', 'Swam alone'], ['🚽', 'Tak pakai lampin lagi', 'Out of nappies'], ['🖍️', 'Lukisan pertama', 'First drawing'],
    ['🚲', 'Naik basikal sendiri', 'Rode a bike alone'], ['🎒', 'Hari pertama sekolah', 'First day of school'], ['📖', 'Baca sendiri', 'Read alone'],
    ['🤲', 'Puasa penuh pertama', 'First full day of fasting'], ['🪥', 'Gigi tercabut', 'Lost a tooth'], ['✈️', 'Naik kapal terbang', 'First flight'],
  ] },
  { title: t('Untuk sesiapa', 'For anyone'), own: true, list: [
    ['💼', 'Kerja pertama', 'First job'], ['🚗', 'Kereta pertama', 'First car'], ['🏠', 'Rumah pertama', 'First home'],
    ['💍', 'Hari nikah', 'Wedding day'], ['🎓', 'Tamat belajar', 'Graduated'], ['🏆', 'Menang pertama', 'First win'],
  ] },
];

/** Things that only have one first time. `own` ones aren't about a child. */
export const FIRSTS = ALL.map((g) => ({ title: g.title, own: !!g.own, list: g.list.map(([face, ms, en]): [string, string] => [face, t(ms, en)]) }));

const NAMES = new Map(ALL.flatMap((g) => g.list.flatMap(([, ms, en]) => [[ms, t(ms, en)], [en, t(ms, en)]] as [string, string][])));
/** What a first time is called. A ready-made name follows the language of the app, whichever one it was picked in. */
export const firstName = (f: First) => NAMES.get(f.name) ?? f.name;

/** Entries that mark a first time, from the latest. */
export const firsts = (entries: Entry[], kid?: string) => entries.filter((e) => e.first && (!kid || e.first.kid === kid)).sort((a, b) => b.at - a.at);
