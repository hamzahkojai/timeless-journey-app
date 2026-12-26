import { t } from './lang';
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
  pack('hari', '☀️', t('Hari ini', 'Today'), '#ffc24b', t('Cepat, seminit pun jadi', 'Quick ones, a minute is enough')),
  pack('syukur', '🌼', t('Syukur', 'Gratitude'), '#ffd98a', t('Benda baik yang senang terlepas pandang', 'Good things that are easy to miss')),
  pack('iman', '🤲', t('Iman', 'Faith'), '#8fd3b6', t('Antara kau dengan Tuhan', 'Between you and God')),
  pack('diri', '🪞', t('Diri', 'Self'), '#c9b6ff', t('Siapa kau, sekarang dan dulu', 'Who you are, now and before')),
  pack('hati', '💭', t('Hati', 'Heart'), '#8f9bf0', t('Perlahan sekejap, dengar apa yang berat', 'Slow down and hear what feels heavy')),
  pack('kecil', '🌈', t('Benda kecil', 'Small things'), '#9fdcf2', t('Bunyi, bau dan rasa setiap hari', 'Everyday sounds, smells and tastes')),
  pack('keluarga', '🏡', t('Keluarga', 'Family'), '#ff9a86', t('Untuk orang yang kau sayang', 'For the people you love')),
  pack('anak', '🧸', t('Anak', 'Children'), '#ffc3a0', t('Si kecil cepat besar, tulis sekarang', 'They grow up fast, so write it now')),
  pack('kawan', '🤝', t('Kawan', 'Friends'), '#7cc8e8', t('Geng lama, geng baru', 'Old friends and new ones')),
  pack('pasangan', '💞', t('Pasangan', 'Love'), '#ff9dbb', t('Berdua, atau tengah mencari', 'Together, or still looking')),
  pack('sihat', '💪', t('Kesihatan', 'Health'), '#a5d977', t('Badan, tidur dan tenaga', 'Body, sleep and energy')),
  pack('kerja', '💼', t('Kerja', 'Work'), '#b7c4d6', t('Pejabat, kelas dan cita-cita', 'Office, class and ambitions')),
  pack('duit', '💸', t('Duit', 'Money'), '#9ad7a0', t('Belanja, simpan dan rezeki', 'Spending, saving and blessings')),
  pack('haiwan', '🐈', t('Haiwan', 'Animals'), '#e8c08e', t('Si bulu, si sisik dan si bising', 'Furry, scaly and noisy ones')),
  pack('makan', '🍜', t('Makan', 'Food'), '#ffb067', t('Setiap hidangan ada cerita', 'Every dish has a story')),
  pack('jalan', '🧭', t('Berjalan', 'Travel'), '#6fc6c4', t('Kampung, pantai dan jalan jauh', 'Hometowns, beaches and long roads')),
  pack('kenangan', '📼', t('Kenangan', 'Memories'), '#d9a0d6', t('Tulis sebelum lupa', 'Write it before you forget')),
  pack('esok', '🌱', t('Esok', 'Tomorrow'), '#7bc47f', t('Rancang, angan-angan, azam', 'Plans, dreams and resolutions')),
  pack('imaginasi', '🪄', t('Imaginasi', 'Imagination'), '#e58fc0', t('Kalau, macam mana dan apa jadi', 'What if, how, and what then')),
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
  { face: '😞', name: t('Teruk', 'Awful') },
  { face: '😕', name: t('Kurang', 'Meh') },
  { face: '😐', name: t('Biasa', 'Okay') },
  { face: '🙂', name: t('Baik', 'Good') },
  { face: '🤩', name: t('Terbaik', 'Great') },
];
