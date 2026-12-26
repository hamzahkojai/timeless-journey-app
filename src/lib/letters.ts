import { dayKey, longDate } from './dates';
import { amount, t } from './lang';
import { native, newId } from './native';
import { blankEntry, dropFiles, live, saveEntry, useApp } from './store';
import type { Entry, Kid, Letter } from './types';

const { setState: set, getState: get } = useApp;

/** Midnight at the start of a day written as YYYY-MM-DD. */
export const dayTime = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
export const daysTo = (day: string, now = Date.now()) => Math.round((dayTime(day) - dayTime(dayKey(now))) / 864e5);
/** The same date some months on. The 31st becomes the last day of a shorter month. */
export function after(months: number, now = Date.now()) {
  const d = new Date(now);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return dayKey(d.getTime());
}
/** A child's birthday at some age, when it is still to come. */
export function birthdayAt(k: Kid, age: number, now = Date.now()) {
  const [y, m, d] = k.birth.split('-').map(Number);
  if (!y || !m || !d) return undefined;
  const day = dayKey(new Date(y + age, m - 1, d).getTime());
  return daysTo(day, now) > 0 ? day : undefined;
}
export function wait(day: string, now = Date.now()) {
  const n = daysTo(day, now);
  if (n <= 0) return t('Dah sampai', 'Arrived');
  if (n === 1) return t('Esok', 'Tomorrow');
  if (n < 60) return t(`${n} hari lagi`, `In ${n} days`);
  const a = new Date(now), b = new Date(dayTime(day));
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0);
  const years = Math.floor(months / 12), rest = months % 12;
  const long = [years && amount(years, 'tahun', 'year'), rest && years < 5 && amount(rest, 'bulan', 'month')].filter(Boolean).join(' ');
  return t(`${long} lagi`, `In ${long}`);
}

export type State = 'draft' | 'locked' | 'here' | 'read';
export const stateOf = (l: Letter, now = Date.now()): State => (l.openedAt ? 'read' : !l.sealedAt ? 'draft' : daysTo(l.day, now) > 0 ? 'locked' : 'here');
const ORDER: State[] = ['here', 'draft', 'locked', 'read'];
/** Those that have arrived first, then the next to come, and what was read last. */
export const sorted = (letters: Record<string, Letter>, now = Date.now()) =>
  Object.values(letters).sort((a, b) => {
    const x = stateOf(a, now), y = stateOf(b, now);
    return ORDER.indexOf(x) - ORDER.indexOf(y) || (x === 'read' ? b.openedAt! - a.openedAt! : a.day.localeCompare(b.day) || a.createdAt - b.createdAt);
  });
export const blank = (l: Letter) => !l.text.trim() && !l.media.length;
export const newLetter = (): Letter => ({ id: newId(), to: '', text: '', media: [], day: after(12), createdAt: Date.now(), updatedAt: Date.now() });
export const toWhom = (l: Letter) => l.to.trim() || t('aku', 'me');

export async function saveLetter(l: Letter) {
  const old = get().letters[l.id];
  const next = { ...l, updatedAt: Date.now() };
  await native.saveDoc({ type: 'letter', id: l.id, json: JSON.stringify(next) });
  set((s) => ({ letters: { ...s.letters, [l.id]: next } }));
  if (old) await dropFiles(old.media.filter((m) => !next.media.some((x) => x.id === m.id)).map((m) => m.file));
}
export async function dropLetter(id: string) {
  const l = get().letters[id];
  if (!l) return;
  await native.deleteDoc({ type: 'letter', id });
  set((s) => { const { [id]: _, ...letters } = s.letters; return { letters }; });
  await dropFiles(l.media.map((m) => m.file));
  await tellPhone();
}

/** Gives the phone the days on which to say that a letter is here. `ask` may bring up the question about notifications. */
export async function tellPhone(ask = false) {
  const list = Object.values(get().letters).filter((l) => l.sealedAt && !l.openedAt)
    .map((l) => ({ id: l.id, day: l.day, title: t(`Surat untuk ${toWhom(l)} dah sampai`, `Your letter to ${toWhom(l)} has arrived`), text: t(`Ditulis pada ${longDate(l.sealedAt!)}. Tekan untuk buka.`, `Written on ${longDate(l.sealedAt!)}. Tap to open.`) }));
  return native.setLetters({ list, ask });
}
export async function seal(l: Letter) {
  await saveLetter({ ...l, sealedAt: Date.now() });
  return (await tellPhone(true)).allowed;
}
/** Puts an opened letter in the journal, on the day it was written. */
export async function keepAsEntry(l: Letter): Promise<Entry> {
  const e: Entry = { ...blankEntry(undefined, l.sealedAt ?? l.createdAt), title: t(`Surat untuk ${toWhom(l)}`, `Letter to ${toWhom(l)}`), text: l.text, media: l.media };
  await saveEntry(e);
  await saveLetter({ ...l, entryId: e.id });
  return e;
}
export const entryOf = (l: Letter, entries: Record<string, Entry>) => (l.entryId ? live(entries).find((e) => e.id === l.entryId) : undefined);
