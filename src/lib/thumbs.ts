import { native, pathUrl } from './native';

/** Small pictures of the phone's gallery, a few at a time. One that has left the screen before its turn is dropped, so a jump far down doesn't wait for everything it passed. */
const ready = new Map<string, string>();
const line: { uri: string; ok: (url: string) => void; no: () => void }[] = [];
const AT_ONCE = 3;
let busy = 0;

export const late = <T,>(job: Promise<T>, ms: number) => Promise.race([job, new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), ms))]);

function go() {
  while (busy < AT_ONCE && line.length) {
    const w = line.shift()!;
    busy++;
    void late(native.galleryThumb({ uri: w.uri }), 15_000)
      .then((r) => {
        const url = pathUrl(r.path);
        ready.set(w.uri, url);
        w.ok(url);
      })
      .catch(w.no)
      .finally(() => { busy--; go(); });
  }
}

export const thumbNow = (uri: string) => ready.get(uri) ?? '';
export const forget = (uri: string) => void ready.delete(uri);

/** Asks for a small picture. The answer is the way to stop asking. */
export function want(uri: string, ok: (url: string) => void, no: () => void) {
  const w = { uri, ok, no };
  // Lines that only fly past never get in the queue.
  const wait = setTimeout(() => { line.push(w); go(); }, 80);
  return () => {
    clearTimeout(wait);
    const at = line.indexOf(w);
    if (at >= 0) line.splice(at, 1);
    w.ok = w.no = () => {};
  };
}
