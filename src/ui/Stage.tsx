import { RotateCw, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { t } from '../lib/lang';
import type { Placed } from '../lib/types';
import { StuckBody, stuckStyle } from './pieces';

const turn = (a: { x: number; y: number }, b: { x: number; y: number }) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(b.x - a.x, b.y - a.y) || 1;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Drag with one finger, resize and turn with two, or use the round handle. */
export function Stage({ items, set, chosen, choose }: { items: Placed[]; set: (f: (all: Placed[]) => Placed[]) => void; chosen?: string; choose: (id?: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ item: Placed; a: { x: number; y: number }; b?: { x: number; y: number }; handle?: boolean } | undefined>(undefined);
  const item = items.find((p) => p.id === chosen);

  const begin = (p: Placed, handle = false) => {
    const [a, b] = [...fingers.current.values()];
    start.current = { item: p, a, b, handle };
  };
  const down = (e: React.PointerEvent, p?: Placed, handle?: boolean) => {
    e.stopPropagation();
    box.current!.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const target = fingers.current.size > 1 ? item : p;
    if (!target) return choose(undefined);
    if (target.id !== chosen) {
      choose(target.id);
      set((all) => [...all.filter((x) => x.id !== target.id), target]);
    }
    begin(target, handle);
  };
  const move = (e: React.PointerEvent) => {
    if (!fingers.current.has(e.pointerId) || !start.current) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = box.current!.getBoundingClientRect();
    const { item: p, a, b, handle } = start.current;
    const [n, m] = [...fingers.current.values()];
    let next = p;
    if (handle) {
      const c = { x: r.left + p.x * r.width, y: r.top + p.y * r.height };
      next = { ...p, s: clamp((p.s * far(c, n)) / far(c, a), 0.25, 5), r: p.r + turn(c, n) - turn(c, a) };
    } else if (b && m) {
      next = { ...p, s: clamp((p.s * far(n, m)) / far(a, b), 0.25, 5), r: p.r + turn(n, m) - turn(a, b), x: p.x + (n.x + m.x - a.x - b.x) / 2 / r.width, y: p.y + (n.y + m.y - a.y - b.y) / 2 / r.height };
    } else {
      next = { ...p, x: p.x + (n.x - a.x) / r.width, y: p.y + (n.y - a.y) / r.height };
    }
    next = { ...next, x: clamp(next.x, 0, 1), y: clamp(next.y, 0, 1) };
    set((all) => all.map((x) => (x.id === p.id ? next : x)));
  };
  const up = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size && item) begin(item);
    else start.current = undefined;
  };
  const knob = { position: 'absolute', width: 34, height: 34, borderRadius: 17, background: '#fff', color: '#1a2c40', display: 'grid', placeItems: 'center', boxShadow: '0 2px 8px #0007' } as const;

  return (
    <div className="layer edit" ref={box} onPointerDown={(e) => down(e)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {items.map((p) => (
        <div key={p.id} className={`stuck${p.type === 'text' ? ' text' : ''}${p.id === chosen ? ' on' : ''}`} style={stuckStyle(p)} onPointerDown={(e) => down(e, p)}>
          <div className="slap"><StuckBody p={p} /></div>
          {p.id === chosen && (
            <>
              <span style={{ ...knob, right: -24, bottom: -24, transform: `scale(${1 / p.s})` }} onPointerDown={(e) => down(e, p, true)}><RotateCw size={17} /></span>
              <button
                style={{ ...knob, left: -24, top: -24, transform: `scale(${1 / p.s})` }} aria-label={t('Buang stiker', 'Remove sticker')}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => { choose(undefined); set((all) => all.filter((x) => x.id !== p.id)); }}
              ><Trash2 size={17} /></button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
