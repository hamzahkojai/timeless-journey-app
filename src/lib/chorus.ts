import { t } from './lang';

/**
 * Finds the part of a song worth starting from: usually the chorus.
 * Follows the idea of pychorus (Vivek Jayaram, MIT) and Bartsch & Wakefield's audio thumbnailing: a chorus comes back
 * with the same harmony, so the song is compared with itself. Loudness then settles which repeat is the lively one.
 */
export interface Listened {
  /** Seconds into the song. */
  start: number;
  /** Loudness from 0 to 1, evenly spread over the song, for drawing. */
  wave: number[];
  length: number;
}

const RATE = 11025, SIZE = 4096, HOP = 2048;
export const BARS = 72;

/** Turns a real signal into the strength of each frequency. */
function makeFft() {
  const cos = new Float32Array(SIZE / 2), sin = new Float32Array(SIZE / 2), flip = new Uint16Array(SIZE);
  for (let i = 0; i < SIZE / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / SIZE); sin[i] = -Math.sin((2 * Math.PI * i) / SIZE); }
  const bits = Math.log2(SIZE);
  for (let i = 0; i < SIZE; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); flip[i] = r; }
  const re = new Float32Array(SIZE), im = new Float32Array(SIZE), out = new Float32Array(SIZE / 2);
  return (x: Float32Array, from: number) => {
    for (let i = 0; i < SIZE; i++) { re[flip[i]] = (x[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE)); im[flip[i]] = 0; }
    for (let half = 1; half < SIZE; half *= 2) {
      const step = SIZE / 2 / half;
      for (let i = 0; i < SIZE; i += half * 2) {
        for (let k = 0; k < half; k++) {
          const a = i + k, b = a + half, c = cos[k * step], s = sin[k * step];
          const r = re[b] * c - im[b] * s, m = re[b] * s + im[b] * c;
          re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m;
        }
      }
    }
    for (let i = 0; i < SIZE / 2; i++) out[i] = Math.hypot(re[i], im[i]);
    return out;
  };
}

const spread = (v: Float32Array) => {
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const dev = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) || 1;
  return v.map((x) => (x - mean) / dev);
};

/** `x` is one channel at 11025 samples a second. */
export function findBest(x: Float32Array): Listened {
  const length = x.length / RATE;
  const each = x.length / BARS;
  const loud = Array.from({ length: BARS }, (_, b) => {
    let sum = 0;
    const from = Math.floor(b * each), to = Math.floor((b + 1) * each);
    for (let i = from; i < to; i++) sum += x[i] * x[i];
    return Math.sqrt(sum / Math.max(1, to - from));
  });
  const top = Math.max(...loud) || 1;
  const wave = loud.map((v) => Math.round((v / top) * 100) / 100);
  if (length < 45) return { start: 0, wave, length };

  // One row for every 0.19 seconds: how strong each of the 12 notes is, and how loud.
  const n = Math.floor((x.length - SIZE) / HOP) + 1;
  const fft = makeFft();
  const notes = Array.from({ length: SIZE / 2 }, (_, i) => {
    const hz = (i * RATE) / SIZE;
    return hz < 80 || hz > 2100 ? -1 : ((Math.round(12 * Math.log2(hz / 440)) % 12) + 12) % 12;
  });
  const chroma = new Float32Array(n * 12), power = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    const s = fft(x, t * HOP);
    let sum = 0;
    for (let i = 0; i < s.length; i++) {
      sum += s[i] * s[i];
      // The square root keeps one loud voice or drum from hiding the harmony.
      if (notes[i] >= 0) chroma[t * 12 + notes[i]] += Math.sqrt(s[i]);
    }
    power[t] = Math.log(1e-6 + Math.sqrt(sum));
    let mean = 0, size = 0;
    for (let k = 0; k < 12; k++) mean += chroma[t * 12 + k] / 12;
    for (let k = 0; k < 12; k++) size += (chroma[t * 12 + k] -= mean) ** 2;
    size = Math.sqrt(size) || 1;
    for (let k = 0; k < 12; k++) chroma[t * 12 + k] /= size;
  }

  // For every distance between two moments, how alike is the music for the next 15 seconds?
  const sec = RATE / HOP;
  const span = Math.round(15 * sec), near = Math.round(20 * sec), last = n - span;
  const best = new Float32Array(last), second = new Float32Array(last);
  const alike = new Float32Array(n + 1);
  const mark = (t: number, v: number) => {
    if (v > best[t]) { second[t] = best[t]; best[t] = v; } else if (v > second[t]) second[t] = v;
  };
  for (let gap = near; gap < last; gap++) {
    for (let t = 0; t + gap < n; t++) {
      let dot = 0;
      for (let k = 0; k < 12; k++) dot += chroma[t * 12 + k] * chroma[(t + gap) * 12 + k];
      alike[t + 1] = alike[t] + dot;
    }
    for (let t = 0; t + gap < last; t++) {
      const v = (alike[t + span] - alike[t]) / span;
      mark(t, v);
      mark(t + gap, v);
    }
  }
  const total = new Float32Array(n + 1);
  for (let t = 0; t < n; t++) total[t + 1] = total[t] + power[t];
  const mean = (a: number, b: number) => (total[Math.min(n, b)] - total[Math.max(0, a)]) / Math.max(1, Math.min(n, b) - Math.max(0, a));
  const again = spread(best.map((v, t) => v + 0.5 * second[t]));
  const energy = spread(best.map((_, t) => mean(t, t + span)));
  const lift = spread(best.map((_, t) => mean(t, t + Math.round(6 * sec)) - mean(t - Math.round(6 * sec), t)));
  let at = 0, high = -Infinity;
  for (let t = 0; t < last; t++) {
    const where = t / n;
    // Skip the intro, and prefer an early chorus to the same one near the end.
    if (where < 0.1 || where > 0.8) continue;
    const v = again[t] + 0.8 * Math.min(energy[t], 1.5) + 0.5 * Math.min(lift[t], 2) - 0.8 * where;
    if (v > high) { high = v; at = t; }
  }
  // The same part may come earlier. Then that one is the first chorus, the one people wait for.
  const same = (t: number) => {
    let dot = 0;
    for (let i = 0; i < span * 12; i++) dot += chroma[t * 12 + i] * chroma[at * 12 + i];
    return dot / span;
  };
  for (let t = Math.ceil(n * 0.1); t < at - near; t++) {
    if (energy[t] < energy[at] - 0.6 || same(t) < best[at] * 0.93) continue;
    let peak = t;
    for (let k = t; k < Math.min(at - near, t + Math.round(4 * sec)); k++) if (same(k) > same(peak)) peak = k;
    at = peak;
    break;
  }
  return { start: Math.round((at / sec) * 10) / 10, wave, length };
}

/** Longer than this is a mix or a talk, and would fill the phone's memory. */
export const TOO_LONG = 12 * 60_000;
const heard = new Map<string, Promise<Listened>>();
/** Listens to a whole song file, once. */
export function listen(url: string): Promise<Listened> {
  let job = heard.get(url);
  if (!job) {
    job = (async () => {
      const file = await (await fetch(url)).arrayBuffer();
      const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file);
      const x = sound.getChannelData(0).slice();
      if (sound.numberOfChannels > 1) { const y = sound.getChannelData(1); for (let i = 0; i < x.length; i++) x[i] = (x[i] + y[i]) / 2; }
      const worker = new Worker(new URL('./chorus.worker.ts', import.meta.url), { type: 'module' });
      try {
        return await new Promise<Listened>((ok, no) => {
          worker.onmessage = (e) => ok(e.data);
          worker.onerror = () => no(new Error(t('Lagu ni tak dapat dibaca.', 'This song can\'t be read.')));
          worker.postMessage(x, [x.buffer]);
        });
      } finally {
        worker.terminate();
      }
    })();
    heard.set(url, job);
    job.catch(() => heard.delete(url));
  }
  return job;
}
