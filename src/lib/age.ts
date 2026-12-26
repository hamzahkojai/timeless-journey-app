import { amount, t } from './lang';

/** An age on a day, as people say it: days for a newborn, then months, then years. Nothing before the birth. */
export function ageOn(birth: string, at: number): string | undefined {
  const [y, m, d] = birth.split('-').map(Number);
  if (!y || !m || !d) return undefined;
  const now = new Date(at);
  const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  /** The birthday, some months on. A month too short for it ends sooner. */
  const after = (n: number) => Date.UTC(y, m - 1 + n, Math.min(d, new Date(Date.UTC(y, m + n, 0)).getUTCDate()));
  if (day < after(0)) return undefined;
  let months = (now.getFullYear() - y) * 12 + now.getMonth() - (m - 1);
  if (after(months) > day) months--;
  const days = Math.round((day - after(months)) / 864e5);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (!months) return days ? amount(days, 'hari', 'day') : t('hari lahir 🎂', 'born today 🎂');
  if (years) return !rest && !days ? t(`genap ${years} tahun 🎂`, `${amount(years, '', 'year')} 🎂`) : `${amount(years, 'tahun', 'year')}${rest ? ` ${amount(rest, 'bulan', 'month')}` : ''}`;
  return `${amount(months, 'bulan', 'month')}${days ? ` ${amount(days, 'hari', 'day')}` : ''}`;
}

/** The age in as few words as it needs: a grown-up doesn't count the months. */
export function shortAge(birth: string, at = Date.now()): string | undefined {
  const full = ageOn(birth, at);
  const years = Number(full?.match(/(\d+) (?:tahun|year)/)?.[1] ?? 0);
  return years >= 13 ? amount(years, 'tahun', 'year') : full?.replace(/^genap /, '').replace(' 🎂', '');
}

/** The next birthday: how many days away, and the age it brings. */
export function nextBirthday(birth: string, at = Date.now()): { days: number; age: number } | undefined {
  const [y, m, d] = birth.split('-').map(Number);
  if (!y || !m || !d) return undefined;
  const t = new Date(at);
  const today = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
  for (let year = Math.max(t.getFullYear(), y + 1); ; year++) {
    const on = Date.UTC(year, m - 1, Math.min(d, new Date(Date.UTC(year, m, 0)).getUTCDate()));
    if (on >= today) return { days: Math.round((on - today) / 864e5), age: year - y };
  }
}
