export type Lang = 'ms' | 'en';

let now: Lang = 'ms';

/**
 * main.tsx sets this before any screen is loaded, so a list made once at the top of a file is in the right language too.
 * Changing it later takes a reload: see changeLang in relang.ts.
 */
export const speak = (l: Lang) => {
  now = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
};
export const lang = () => now;

/** Every word on the screen goes through here, in Malay and in English. */
export const t = (ms: string, en: string) => (now === 'en' ? en : ms);

/** A number of things. Malay has one word for one and for many. */
export const amount = (n: number, ms: string, one: string, many = `${one}s`) => `${n} ${t(ms, n === 1 ? one : many)}`;
