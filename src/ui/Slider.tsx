import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { t } from '../lib/lang';

const TALL = 60;

/** The handle at the side of a long list: drag it to get anywhere at once. At rest it is a thin line that covers little of the list but can be dragged all the same. `size` changes when the list grows. */
export function Slider({ page, size, label }: { page: RefObject<HTMLDivElement | null>; size: number; label: (top: number) => string }) {
  const rail = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(false);
  const [held, setHeld] = useState(false);
  const [text, setText] = useState('');
  const [long, setLong] = useState(false);
  const grab = useRef(0);
  const holding = useRef(false);
  const name = useRef(label);
  name.current = label;

  useEffect(() => {
    const p = page.current!;
    let rest = 0;
    const place = () => {
      const room = p.scrollHeight - p.clientHeight;
      const part = room > 0 ? Math.min(1, Math.max(0, p.scrollTop / room)) : 0;
      setLong(p.scrollHeight > p.clientHeight * 3);
      knob.current!.style.transform = `translateY(${part * (rail.current!.clientHeight - TALL)}px)`;
      knob.current!.setAttribute('aria-valuenow', String(Math.round(part * 100)));
      if (holding.current) setText(name.current(p.scrollTop));
    };
    const wake = () => {
      place();
      setAwake(true);
      clearTimeout(rest);
      rest = window.setTimeout(() => setAwake(false), 2500);
    };
    wake();
    p.addEventListener('scroll', wake, { passive: true });
    const o = new ResizeObserver(place);
    o.observe(p);
    o.observe(rail.current!);
    return () => {
      clearTimeout(rest);
      p.removeEventListener('scroll', wake);
      o.disconnect();
    };
  }, [size]);

  const drag = (y: number) => {
    const p = page.current!;
    const r = rail.current!.getBoundingClientRect();
    const part = Math.min(1, Math.max(0, (y - grab.current - r.top) / (r.height - TALL)));
    p.scrollTop = part * (p.scrollHeight - p.clientHeight);
  };
  const drop = () => {
    holding.current = false;
    setHeld(false);
  };
  return (
    <div className={'slider' + (long ? '' : ' off') + (awake || held ? ' awake' : '') + (held ? ' held' : '')} ref={rail}>
      <div
        ref={knob} className="knob" style={{ height: TALL }} role="slider" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-label={t('Skrol laju', 'Fast scroll')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          grab.current = e.clientY - e.currentTarget.getBoundingClientRect().top;
          holding.current = true;
          setText(name.current(page.current!.scrollTop));
          setHeld(true);
        }}
        onPointerMove={(e) => holding.current && drag(e.clientY)} onPointerUp={drop} onPointerCancel={drop}
      >
        {held && text && <b>{text}</b>}
        <i><ChevronUp size={18} strokeWidth={2.6} /><ChevronDown size={18} strokeWidth={2.6} /></i>
      </div>
    </div>
  );
}
