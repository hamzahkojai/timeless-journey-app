import { QUESTIONS, WAS } from './questions';

export interface Pack {
  id: string;
  name: string;
  face: string;
  about: string;
  color: string;
  prompts: string[];
}

/** Strides far enough that two questions in a row come from different packs, and meets every one before repeating. */
function step(n: number) {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let s = Math.max(1, Math.floor(n * 0.382));
  while (gcd(s, n) > 1) s++;
  return s;
}

const pack = (id: string, face: string, name: string, color: string, about: string): Pack => ({ id, face, name, color, about, prompts: QUESTIONS[id].trim().split('\n') });

export const PACKS: Pack[] = [
  pack('hari', '☀️', 'Hari ini', '#ffc24b', 'Cepat, seminit pun jadi'),
  pack('syukur', '🌼', 'Syukur', '#ffd98a', 'Benda baik yang senang terlepas pandang'),
  pack('iman', '🤲', 'Iman', '#8fd3b6', 'Antara kau dengan Tuhan'),
  pack('diri', '🪞', 'Diri', '#c9b6ff', 'Siapa kau, sekarang dan dulu'),
  pack('hati', '💭', 'Hati', '#8f9bf0', 'Perlahan sekejap, dengar apa yang berat'),
  pack('kecil', '🌈', 'Benda kecil', '#9fdcf2', 'Bunyi, bau dan rasa setiap hari'),
  pack('keluarga', '🏡', 'Keluarga', '#ff9a86', 'Untuk orang yang kau sayang'),
  pack('anak', '🧸', 'Anak', '#ffc3a0', 'Si kecil cepat besar, tulis sekarang'),
  pack('kawan', '🤝', 'Kawan', '#7cc8e8', 'Geng lama, geng baru'),
  pack('pasangan', '💞', 'Pasangan', '#ff9dbb', 'Berdua, atau tengah mencari'),
  pack('sihat', '💪', 'Kesihatan', '#a5d977', 'Badan, tidur dan tenaga'),
  pack('kerja', '💼', 'Kerja', '#b7c4d6', 'Pejabat, kelas dan cita-cita'),
  pack('duit', '💸', 'Duit', '#9ad7a0', 'Belanja, simpan dan rezeki'),
  pack('haiwan', '🐈', 'Haiwan', '#e8c08e', 'Si bulu, si sisik dan si bising'),
  pack('makan', '🍜', 'Makan', '#ffb067', 'Setiap hidangan ada cerita'),
  pack('jalan', '🧭', 'Berjalan', '#6fc6c4', 'Kampung, pantai dan jalan jauh'),
  pack('kenangan', '📼', 'Kenangan', '#d9a0d6', 'Tulis sebelum lupa'),
  pack('esok', '🌱', 'Esok', '#7bc47f', 'Rancang, angan-angan, azam'),
  pack('imaginasi', '🪄', 'Imaginasi', '#e58fc0', 'Kalau, macam mana dan apa jadi'),
];

export const ALL_PROMPTS = PACKS.flatMap((p) => p.prompts);

/** Question number `turn`. Every fifth one is the writer's own, when there are any. */
export const question = (turn: number, mine: string[] = [], off: string[] = []) => {
  if (mine.length && turn % 5 === 4) return mine[Math.floor(turn / 5) % mine.length];
  const on = PACKS.filter((p) => !off.includes(p.id)).flatMap((p) => p.prompts);
  const all = on.length ? on : ALL_PROMPTS;
  return all[(turn * step(all.length)) % all.length];
};

/** The questions that have an answer, along with the English one of any that was asked in Malay. */
export const answered = (entries: { prompt?: string }[]) => new Set(entries.flatMap(({ prompt: p }) => (!p ? [] : WAS[p] ? [p, WAS[p]] : [p])));

/** The first turn from `turn` on whose question has no answer yet. When all have one, `turn` itself. */
export const unanswered = (turn: number, done: Set<string>, mine: string[] = [], off: string[] = []) => {
  for (let t = turn; t < turn + ALL_PROMPTS.length * 2; t++) if (!done.has(question(t, mine, off))) return t;
  return turn;
};

export const MOODS = [
  { face: '😞', name: 'Teruk' },
  { face: '😕', name: 'Kurang' },
  { face: '😐', name: 'Biasa' },
  { face: '🙂', name: 'Baik' },
  { face: '🤩', name: 'Terbaik' },
];
