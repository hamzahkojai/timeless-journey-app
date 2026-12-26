import type { Entry } from './types';

/** Things that only have one first time. */
export const FIRSTS: { title: string; list: [string, string][] }[] = [
  { title: 'Bayi', list: [
    ['😊', 'Senyuman pertama'], ['😂', 'Gelak pertama'], ['🌙', 'Tidur sampai pagi'], ['🔄', 'Meniarap sendiri'], ['🪑', 'Duduk sendiri'], ['🐾', 'Merangkak'],
    ['🦷', 'Gigi pertama'], ['🥣', 'Makan pertama'], ['🧍', 'Berdiri sendiri'], ['👣', 'Langkah pertama'], ['💬', 'Perkataan pertama'], ['✂️', 'Gunting rambut pertama'],
  ] },
  { title: 'Makin besar', list: [
    ['🎂', 'Hari jadi pertama'], ['🌙', 'Raya pertama'], ['🏖️', 'Kali pertama ke pantai'], ['🏊', 'Berenang sendiri'], ['🚽', 'Tak pakai lampin lagi'], ['🖍️', 'Lukisan pertama'],
    ['🚲', 'Naik basikal sendiri'], ['🎒', 'Hari pertama sekolah'], ['📖', 'Baca sendiri'], ['🤲', 'Puasa penuh pertama'], ['🪥', 'Gigi tercabut'], ['✈️', 'Naik kapal terbang'],
  ] },
  { title: 'Untuk sesiapa', list: [
    ['💼', 'Kerja pertama'], ['🚗', 'Kereta pertama'], ['🏠', 'Rumah pertama'], ['💍', 'Hari nikah'], ['🎓', 'Tamat belajar'], ['🏆', 'Menang pertama'],
  ] },
];

/** Entries that mark a first time, from the latest. */
export const firsts = (entries: Entry[], kid?: string) => entries.filter((e) => e.first && (!kid || e.first.kid === kid)).sort((a, b) => b.at - a.at);
