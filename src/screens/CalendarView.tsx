import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, PenLine } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useRef, useState } from 'react';
import { DAYS, dayKey, longDate, MONTHS, monthKey, skyCss, weekday } from '../lib/dates';
import { amount, t } from '../lib/lang';
import { src } from '../lib/native';
import { blankEntry, live, open, useApp } from '../lib/store';
import type { Entry } from '../lib/types';
import { useWide } from '../lib/wide';
import { Sheet } from '../ui/kit';
import { EntryRow } from '../ui/Layouts';

/** One month in photos, and under it everything written that month. */
export function CalendarView() {
  const entries = useApp((s) => s.entries);
  const today = dayKey(Date.now());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [way, setWay] = useState(0);
  const [day, setDay] = useState<string>();
  const [empty, setEmpty] = useState<string>();
  const [folded, setSmall] = useState(false);
  // On its side, a tablet has the list next to the month, so nothing needs to fold.
  const small = useWide() !== 2 && folded;
  const [jump, setJump] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { days, months } = useMemo(() => {
    const days = new Map<string, Entry[]>();
    const months = new Map<string, number>();
    for (const e of live(entries)) {
      const k = dayKey(e.at);
      const d = days.get(k);
      if (d) d.push(e);
      else days.set(k, [e]);
      months.set(monthKey(e.at), (months.get(monthKey(e.at)) ?? 0) + 1);
    }
    return { days, months };
  }, [entries]);
  const [y, m] = month.split('-').map(Number);
  const size = new Date(y, m, 0).getDate();
  const lead = new Date(y, m - 1, 1).getDay();
  const keys = Array.from({ length: size }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const list = useMemo(() => [...keys].reverse().flatMap((k) => days.get(k) ?? []), [days, month]);
  const ids = list.map((e) => e.id);
  const go = (to: string) => {
    if (to === month) return;
    setWay(to > month ? 1 : -1);
    setMonth(to);
    setDay(undefined);
    box.current?.scrollTo(0, 0);
  };
  const step = (n: number) => go(monthKey(new Date(y, m - 1 + n, 1).getTime()));
  const tap = (k: string) => {
    if (!days.has(k)) return setEmpty(k);
    setDay(k);
    const row = box.current?.querySelector<HTMLElement>(`[data-day="${k}"]`);
    if (row) box.current!.scrollTo({ top: row.offsetTop - 4, behavior: 'smooth' });
  };
  // Folded, only the week that matters stays: the chosen day's, or today's, or the newest with something in it.
  const focus = day ?? (month === today.slice(0, 7) ? today : list[0] ? dayKey(list[0].at) : keys[0]);
  const week = Math.floor((lead + +focus.slice(8) - 1) / 7);
  const cells = [...Array<undefined>(lead).fill(undefined), ...keys].filter((_, i) => !small || Math.floor(i / 7) === week);
  const at = empty ? new Date(`${empty}T12:00`).getTime() : 0;

  return (
    <div className="tab caltab">
      <div className="bar calhead">
        <button className="grow which" onClick={() => setJump(true)} aria-label={t('Pilih bulan', 'Choose a month')}><h1>{MONTHS[m - 1]} <span className="soft">{y}</span></h1><ChevronDown size={20} /></button>
        <button className="icon" onClick={() => step(-1)} aria-label={t('Bulan sebelum', 'Previous month')}><ChevronLeft /></button>
        <button className="icon" onClick={() => step(1)} aria-label={t('Bulan selepas', 'Next month')}><ChevronRight /></button>
      </div>
      <div className="week">{DAYS.map((d) => <span key={d}>{d.slice(0, 3)}</span>)}</div>
      <motion.div className="calbox" onPanEnd={(_, i) => Math.abs(i.offset.x) > 60 && Math.abs(i.offset.x) > Math.abs(i.offset.y) * 1.5 && step(i.offset.x < 0 ? 1 : -1)}>
        <AnimatePresence mode="popLayout" initial={false} custom={way}>
          <motion.div key={month} className="days" custom={way} variants={{ from: (w: number) => ({ x: `${w * 60}%`, opacity: 0 }), here: { x: 0, opacity: 1 }, to: (w: number) => ({ x: `${w * -60}%`, opacity: 0 }) }} initial="from" animate="here" exit="to" transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}>
            {cells.map((k, i) => {
              if (!k) return <span key={'x' + i} />;
              const here = days.get(k);
              const pic = here?.flatMap((e) => e.media).find((x) => x.thumb);
              return (
                <button key={k} className={`day${here ? ' has' : ''}${k === today ? ' today' : ''}${k > today ? ' later' : ''}${k === day ? ' chosen' : ''}`} onClick={() => tap(k)} aria-label={`${+k.slice(8)} ${MONTHS[m - 1]}${here ? `, ${amount(here.length, 'entri', 'entry', 'entries')}` : ''}`}>
                  {here && (pic ? <img src={src.thumb(pic)} alt="" loading="lazy" decoding="async" /> : <span className="fill" style={{ position: 'absolute', background: skyCss(here[0].at) }} />)}
                  <span>{+k.slice(8)}</span>
                  {here && here.length > 1 && <em>{here.length}</em>}
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </motion.div>
      <button className="fold" onClick={() => setSmall(!small)} aria-label={small ? t('Tunjuk sebulan', 'Show the whole month') : t('Tunjuk seminggu', 'Show one week')}>{small ? <ChevronDown size={20} /> : <ChevronUp size={20} />}</button>
      <div className="scroll tabbed callist" ref={box}>
        {list.map((e, i) => {
          const k = dayKey(e.at);
          const first = !i || dayKey(list[i - 1].at) !== k;
          return <div key={e.id} data-day={first ? k : undefined} className={k === day ? 'chosen' : ''}><EntryRow e={e} day={first} onClick={() => open({ name: 'entry', id: e.id, list: ids })} /></div>;
        })}
        {!list.length && <div className="empty" style={{ padding: '26px 20px' }}><p>{t('Belum ada jurnal bulan ni. Tekan satu tarikh untuk mula menulis.', 'Nothing written this month yet. Tap a date to start.')}</p></div>}
      </div>
      <Sheet open={!!empty} close={() => setEmpty(undefined)} title={empty && `${weekday(at)}, ${longDate(at)}`}>
        <p className="soft" style={{ paddingBottom: 18 }}>{t('Belum ada apa-apa pada hari ni.', 'Nothing on this day yet.')}</p>
        <button className="btn gold wide" onClick={() => {
          setEmpty(undefined);
          const now = new Date();
          const d = new Date(at);
          d.setHours(now.getHours(), now.getMinutes());
          open({ name: 'editor', entry: blankEntry(undefined, d.getTime()), isNew: true });
        }}><PenLine size={18} /> {t('Tulis untuk hari ni', 'Write for this day')}</button>
      </Sheet>
      <Sheet open={jump} close={() => setJump(false)} title={t('Pergi ke bulan', 'Go to month')}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
          {[...new Set([today.slice(0, 7), ...months.keys()])].sort().reverse().map((k) => <button key={k} className={'chip' + (k === month ? ' on' : '')} onClick={() => { setJump(false); go(k); }}>{MONTHS[+k.slice(5) - 1]} {k.slice(0, 4)} <span className="small" style={{ opacity: 0.7 }}>{months.get(k) ?? 0}</span></button>)}
        </div>
      </Sheet>
    </div>
  );
}
