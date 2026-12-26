import { question } from './prompts';
import type { Settings } from './types';

type Reminder = Settings['reminder'];
export const DAY = 24 * 60;
export const EVERY = [1, 2, 3, 4, 6, 8];
/** Nine in the morning to eleven at night, so that a night's sleep isn't broken unless the writer asks for it. */
export const FROM = 9 * 60;
export const UNTIL = 23 * 60;

/** The times of day to remind at, in minutes after midnight, in the order they come. An end that isn't after the start is on the next day. */
export function timesOf({ hour, minute, every, from = FROM, until = UNTIL, allNight }: Reminder): number[] {
  if (!every) return [hour * 60 + minute];
  const span = allNight ? DAY - 1 : (until - from + DAY) % DAY;
  const out: number[] = [];
  for (let t = 0; t <= span; t += every * 60) out.push((from + t) % DAY);
  return out;
}

export const hhmm = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
export const minutesOf = (v: string) => {
  const [h, m] = v.split(':').map(Number);
  return Number.isNaN(h) || m === undefined || Number.isNaN(m) ? undefined : h * 60 + m;
};

/** A few months of questions for the phone to go through while the app is closed: the same mix as the daily one. */
export function promptsFrom(turn: number, done: Set<string>, mine: string[] = [], off: string[] = []): string[] {
  const all = Array.from({ length: 500 }, (_, i) => question(turn + i, mine, off));
  const left = all.filter((q) => !done.has(q));
  return [...new Set(left.length ? left : all)];
}
