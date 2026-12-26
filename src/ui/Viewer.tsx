import { X } from 'lucide-react';
import { animate, motion, useMotionValue } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../lib/lang';
import { src } from '../lib/native';
import type { Media } from '../lib/types';
import { Film } from './Film';
import { useLayer } from './kit';

type Pics = { full: string; small: string };
/** A photo or video of an entry, or one still in the phone's gallery. */
export type Shown = Pick<Media, 'id' | 'kind'>;

/** One photo. Pinch or double tap to look closer, drag it down to close. */
function Shot({ pics, on, big, setBig, close }: { pics: Pics; on: boolean; big: boolean; setBig: (b: boolean) => void; close: () => void }) {
  const img = useRef<HTMLImageElement>(null);
  const scale = useMotionValue(1);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const to = (s: number) => {
    void animate(scale, s, { duration: 0.22 });
    if (s === 1) {
      void animate(x, 0, { duration: 0.22 });
      void animate(y, 0, { duration: 0.22 });
    }
    setBig(s > 1);
  };
  useEffect(() => { if (!on && scale.get() !== 1) to(1); }, [on]);
  useEffect(() => {
    const el = img.current!;
    let start = 0;
    let from = 1;
    const gap = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      // Two fingers are for zooming, so the row of photos must not slide.
      e.preventDefault();
      if (!start) {
        start = gap(e.touches);
        from = scale.get();
        setBig(true);
      }
      scale.set(Math.min(5, Math.max(0.8, (from * gap(e.touches)) / start)));
    };
    const end = (e: TouchEvent) => {
      if (!start || e.touches.length > 1) return;
      start = 0;
      if (scale.get() < 1.15) to(1);
    };
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);
  const reach = big ? { left: -innerWidth, right: innerWidth, top: -innerHeight * 0.8, bottom: innerHeight * 0.8 } : undefined;
  return (
    <motion.img
      ref={img} src={pics.full} alt="" draggable={false} onError={(e) => { if (pics.small && !e.currentTarget.src.endsWith(pics.small)) e.currentTarget.src = pics.small; }}
      style={{ scale, x, y, touchAction: big ? 'none' : 'pan-x' }}
      drag={big ? true : 'y'} dragSnapToOrigin={!big} dragConstraints={reach} dragMomentum={false}
      onDragEnd={(_, i) => !big && Math.abs(i.offset.y) > 120 && close()} onDoubleClick={() => to(scale.get() > 1 ? 1 : 2.6)}
    />
  );
}

function Slide<T extends Shown>({ m, find, play, ...p }: { m: T; find: (m: T) => Pics | Promise<Pics>; play: (m: T) => void; on: boolean; big: boolean; setBig: (b: boolean) => void; close: () => void }) {
  const [pics, setPics] = useState<Pics>();
  useEffect(() => {
    let off = false;
    void Promise.resolve(find(m)).then((x) => !off && setPics(x)).catch(() => !off && setPics({ full: '', small: '' }));
    return () => { off = true; };
  }, [m.id]);
  if (!pics) return null;
  if (m.kind !== 'video') return <Shot pics={pics} {...p} />;
  return <Film url={pics.full} poster={pics.small} on={p.on} play={() => play(m)} close={p.close} />;
}

const own = (m: Shown) => ({ full: src.full(m as Media), small: src.thumb(m as Media) });

/** Photos and videos over the whole screen, one swipe apart. `play` opens the phone's own player, for a video that can't play here. `from` is how many come before the first of `all`. */
export function Viewer<T extends Shown>({ all, first, play, close, find = own, total = all.length, from = 0, foot }: { all: T[]; first: number; play: (m: T) => void; close: () => void; find?: (m: T) => Pics | Promise<Pics>; total?: number; from?: number; foot?: (m: T) => ReactNode }) {
  useLayer(close);
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(first);
  const [big, setBig] = useState(false);
  useEffect(() => { row.current!.scrollLeft = first * row.current!.clientWidth; }, []);
  // Turning the phone changes the width of every slide.
  useEffect(() => {
    const stay = () => { row.current!.scrollLeft = at * row.current!.clientWidth; };
    addEventListener('resize', stay);
    return () => removeEventListener('resize', stay);
  }, [at]);
  return (
    <motion.div className={'viewer' + (foot ? ' footed' : '')} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="slides" ref={row} style={{ overflowX: big ? 'hidden' : undefined }} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {all.map((m, i) => (
          <div key={m.id} className="slide">
            {Math.abs(i - at) < 2 && <Slide m={m} find={find} play={play} on={i === at} big={big && i === at} setBig={setBig} close={close} />}
          </div>
        ))}
      </div>
      <div className="float"><button className="icon" onClick={close} aria-label={t('Tutup', 'Close')}><X /></button><span className="grow" />{total > 1 && <span className="count">{from + at + 1} / {total}</span>}</div>
      {foot && all[at] && <div className="foot">{foot(all[at])}</div>}
    </motion.div>
  );
}
