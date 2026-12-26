import { t } from './lang';

export const MONTHS = [t('Januari', 'January'), t('Februari', 'February'), t('Mac', 'March'), 'April', t('Mei', 'May'), t('Jun', 'June'), t('Julai', 'July'), t('Ogos', 'August'), 'September', t('Oktober', 'October'), 'November', t('Disember', 'December')];
export const DAYS = [t('Ahad', 'Sunday'), t('Isnin', 'Monday'), t('Selasa', 'Tuesday'), t('Rabu', 'Wednesday'), t('Khamis', 'Thursday'), t('Jumaat', 'Friday'), t('Sabtu', 'Saturday')];
const pad = (n: number) => String(n).padStart(2, '0');

export const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const monthKey = (ms: number) => dayKey(ms).slice(0, 7);

export const clock = (ms: number) => {
  const d = new Date(ms);
  const h = d.getHours();
  const part = h < 12 ? t('pagi', 'am') : t(h < 14 ? 'tengah hari' : h < 19 ? 'petang' : 'malam', 'pm');
  return `${h % 12 || 12}:${pad(d.getMinutes())} ${part}`;
};
export const longDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export const shortDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
};
export const weekday = (ms: number) => DAYS[new Date(ms).getDay()];

export const greeting = (h = new Date().getHours()) =>
  h < 12 ? t('Selamat pagi', 'Good morning') : h < 14 ? t('Selamat tengah hari', 'Good afternoon') : h < 19 ? t('Selamat petang', 'Good afternoon') : t('Selamat malam', 'Good evening');

export const inputValue = (ms: number) => {
  const d = new Date(ms);
  return `${dayKey(ms)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const length = (ms = 0) => {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

export const bytes = (n: number) =>
  n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`;

/** How many days in a row have an entry. Today doesn't break the run until it is over. */
export const streak = (times: number[], now = Date.now()) => {
  const days = new Set(times.map(dayKey));
  const d = new Date(now);
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d.getTime()))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
};

/** The colour of the sky at an hour. An entry without a photo wears the sky it was written under. */
export const sky = (ms: number): [string, string, string] => {
  const h = new Date(ms).getHours();
  if (h < 5) return ['#0d1030', '#1f1d52', '#3b2f6b'];
  if (h < 7) return ['#2a2a66', '#8a4f86', '#f49a6c'];
  if (h < 11) return ['#3f7fc4', '#7fb6de', '#ffe0a3'];
  if (h < 16) return ['#1f6fb8', '#4aa3d8', '#b8e2ec'];
  if (h < 18) return ['#3f6fae', '#e0a05c', '#ffc24b'];
  if (h < 20) return ['#38275e', '#b8476a', '#ff8a4c'];
  return ['#11143a', '#2b2766', '#5b3f86'];
};
export const skyCss = (ms: number) => `linear-gradient(170deg, ${sky(ms).join(', ')})`;
