import { lang, type Lang } from './lang';
import { native } from './native';
import { STARTERS } from './sort';
import { BOOKS, saveBook, useApp } from './store';
import { saveFolder } from './vault';

/** Each by its own name, so anyone can find theirs. */
export const LANGS: [Lang, string][] = [['ms', 'Bahasa Malaysia'], ['en', 'English']];

const FLAG = 'relang';

/** Names the app gave by itself, which nobody has changed, go along to the new language. */
async function rename(to: Lang) {
  const at = to === 'en' ? 1 : 0;
  const { books, folders } = useApp.getState();
  for (const b of Object.values(books)) {
    const pair = BOOKS.find((p) => p[1 - at] === b.name);
    if (pair) await saveBook({ ...b, name: pair[at] });
  }
  for (const s of STARTERS) {
    const f = folders[s.id];
    if (f && f.name === s.names[1 - at]) await saveFolder({ ...f, name: s.names[at] });
  }
}

/** Starts the screens again in another language, and comes back to the settings when that is where it was chosen. */
export async function changeLang(to: Lang, from: 'settings' | 'start') {
  if (to === lang()) return;
  await rename(to);
  await native.setLanguage({ lang: to });
  sessionStorage.setItem(FLAG, from);
  location.reload();
}

/** Where the language was just changed, if that is why the app started again. It says so once. */
export const relanged = sessionStorage.getItem(FLAG) as 'settings' | 'start' | null;
sessionStorage.removeItem(FLAG);
