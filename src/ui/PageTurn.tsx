import { animate } from 'motion/react';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { give, letGo, pose } from '../lib/turn';

export type Turner = { go: (way: -1 | 1) => void };
type Props = { ids: string[]; id: string; ref?: Ref<Turner>; turned: (id: string) => void; page: (id: string, open: boolean) => ReactNode };

/** Something under the finger that slides sideways itself, such as a row of photos, goes first until it reaches its end. */
function slides(from: EventTarget | null, box: HTMLElement, dx: number) {
  for (let el = from as HTMLElement | null; el && el !== box; el = el.parentElement) {
    if (el instanceof HTMLInputElement && el.type === 'range') return true;
    const room = el.scrollWidth - el.clientWidth;
    if (room < 2 || !/auto|scroll/.test(getComputedStyle(el).overflowX)) continue;
    if (dx < 0 ? el.scrollLeft < room - 2 : el.scrollLeft > 2) return true;
  }
  return false;
}

/** Pages that turn like a book: swipe sideways anywhere and the page follows the finger. The ones on either side wait ready. */
export function PageTurn({ ids, id, ref, turned, page }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<string[]>([]);
  const at = ids.indexOf(id);
  const beside = [ids[at - 1], ids[at + 1]].filter(Boolean);
  const now = useRef({ ids, at, turned, beside });
  now.current = { ids, at, turned, beside };
  const turn = useRef(0);
  const running = useRef<{ stop: () => void; end: () => void }>(undefined);

  const paint = () => {
    const awake = turn.current !== 0;
    for (const el of box.current?.children ?? []) {
      const leaf = el as HTMLElement;
      const p = pose(+leaf.dataset.place!, turn.current);
      leaf.style.visibility = p.shown ? '' : 'hidden';
      leaf.style.transform = p.angle ? `perspective(1400px) rotateY(${p.angle}deg)` : '';
      leaf.style.willChange = awake ? 'transform' : '';
      (leaf.lastElementChild as HTMLElement).style.opacity = String(p.dark);
    }
  };
  const prepare = () => setReady([id, ...beside]);
  useLayoutEffect(() => { turn.current = 0; }, [id]);
  useLayoutEffect(paint);
  // Not while this page is still arriving, so that stays smooth.
  useEffect(() => {
    const wait = setTimeout(prepare, 420);
    return () => clearTimeout(wait);
  }, [id, beside.join()]);

  /** Lets the page fall to one side, from wherever the finger left it. */
  const settle = (way: -1 | 0 | 1, slow = false) => {
    const end = () => {
      running.current?.stop();
      running.current = undefined;
      const { ids, at, turned } = now.current;
      const next = way && ids[at + way];
      if (next) flushSync(() => turned(next));
      else {
        turn.current = 0;
        paint();
      }
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return end();
    const left = Math.abs(way - turn.current);
    const run = animate(turn.current, way, {
      duration: slow ? 0.6 : 0.16 + 0.3 * left, ease: slow ? [0.45, 0, 0.25, 1] : [0.25, 0.6, 0.35, 1],
      onUpdate: (v) => { turn.current = v; paint(); }, onComplete: end,
    });
    running.current = { stop: () => run.stop(), end };
  };

  const show = useRef({ settle, prepare });
  show.current = { settle, prepare };
  useImperativeHandle(ref, () => ({
    go: (way) => {
      running.current?.end();
      if (!now.current.ids[now.current.at + way]) return;
      flushSync(() => show.current.prepare());
      show.current.settle(way, true);
    },
  }), []);

  useEffect(() => {
    const el = box.current!;
    let from: { x: number; y: number; finger: number } | undefined;
    let mine = false;
    let trail: { x: number; t: number }[] = [];
    const bend = (px: number) => { el.style.transform = px ? `translateX(${px}px)` : ''; };
    const start = (e: TouchEvent) => {
      if (e.touches.length > 1) return mine ? drop() : void (from = undefined);
      const t = e.touches[0];
      from = { x: t.clientX, y: t.clientY, finger: t.identifier };
      trail = [];
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const t = [...e.touches].find((x) => x.identifier === from!.finger);
      if (!t) return;
      if (!mine) {
        const dx = t.clientX - from.x, dy = t.clientY - from.y;
        if (Math.hypot(dx, dy) < 6) return;
        // Up and down stays scrolling, and what the browser has begun can't be taken over.
        if (Math.abs(dx) < Math.abs(dy) * 1.2 || !e.cancelable || slides(e.target, el, dx)) return void (from = undefined);
        mine = true;
        running.current?.end();
        flushSync(() => show.current.prepare());
        // Begin from here, or the page would jump to catch up.
        from.x = t.clientX;
      }
      e.preventDefault();
      const dx = t.clientX - from.x;
      trail = [...trail.filter((p) => e.timeStamp - p.t < 90), { x: t.clientX, t: e.timeStamp }];
      const { ids, at } = now.current;
      const next = ids[at - Math.sign(dx)];
      turn.current = next ? Math.max(-1, Math.min(1, -dx / el.clientWidth)) : 0;
      bend(next ? 0 : give(dx, el.clientWidth));
      paint();
    };
    /** The finger is gone without a choice: everything falls back. */
    const drop = () => {
      from = undefined;
      mine = false;
      rest();
      show.current.settle(0);
    };
    const rest = () => {
      if (!el.style.transform) return;
      el.animate([{ transform: el.style.transform }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      bend(0);
    };
    const end = (e: TouchEvent) => {
      if (!mine) return void (from = undefined);
      const [a, b] = [trail[0], trail[trail.length - 1]];
      const still = e.timeStamp - b.t > 90;
      const speed = still || b.t === a.t ? 0 : -((b.x - a.x) / el.clientWidth) / ((b.t - a.t) / 1000);
      from = undefined;
      mine = false;
      rest();
      show.current.settle(letGo(turn.current, speed));
    };
    const cancel = () => (mine ? drop() : void (from = undefined));
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', cancel);
    return () => {
      running.current?.stop();
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
    };
  }, []);

  return (
    <div className="turning" ref={box}>
      {ids.map((x, i) => {
        const place = i - at;
        if (place && (Math.abs(place) > 1 || !ready.includes(x))) return null;
        return <div key={x} className="turnleaf" data-place={place} inert={!!place} style={{ zIndex: 2 - place }}>{page(x, !place)}<i className="turnshade" /></div>;
      })}
    </div>
  );
}
