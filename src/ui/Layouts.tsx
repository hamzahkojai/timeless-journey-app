import { BookOpen, Check, GalleryVertical, Grid3x3, ListTree, Rows3 } from 'lucide-react';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { clock, DAYS, dayKey, longDate, MONTHS, skyCss, weekday } from '../lib/dates';
import { t } from '../lib/lang';
import { src } from '../lib/native';
import { MOODS } from '../lib/prompts';
import { heading, titleOf, visuals } from '../lib/store';
import type { Entry, Layout } from '../lib/types';
import { EntryCard, Pic, Stuck } from './pieces';

export const LAYOUTS: [Layout, string, typeof Rows3][] = [['pages', t('Buku', 'Book'), BookOpen], ['cards', t('Kad', 'Cards'), GalleryVertical], ['line', t('Garis masa', 'Timeline'), ListTree], ['rows', 'Compact', Rows3], ['tiles', t('Petak', 'Grid'), Grid3x3]];

type Props = { list: Entry[]; open: (e: Entry) => void };

const TAG = ['#2f8f7a', '#3f74b8', '#b0567d', '#b07a2f', '#6b62b8', '#4f8f4a'];
/** A tag keeps its colour everywhere. */
const tagColor = (t: string) => TAG[[...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TAG.length];

const DayMark = ({ at, again }: { at: number; /** The same day as the entry before: only said where entries stand side by side. */ again?: boolean }) => {
  const d = new Date(at);
  return <div className={'daymark' + (again ? ' again' : '')}><b>{d.getDate()}</b><span><strong>{MONTHS[d.getMonth()]} {d.getFullYear()}</strong> <span className="soft">{weekday(at)}</span></span></div>;
};
/** Calls `draw` for each entry, saying whether it starts a new day. */
const byDay = (list: Entry[], draw: (e: Entry, first: boolean) => ReactNode) => list.map((e, i) => draw(e, !i || dayKey(list[i - 1].at) !== dayKey(e.at)));

/** One line of a list: the day, the words, the tags and a photo. */
export const EntryRow = memo(({ e, day = true, ticked, onClick }: { e: Entry; day?: boolean; ticked?: boolean; onClick: () => void }) => {
  const pics = visuals(e);
  const d = new Date(e.at);
  const extra = pics.length - 1;
  return (
    <button className="entryrow" onClick={onClick} aria-pressed={ticked}>
      {ticked != null && <span className={'tick' + (ticked ? ' on' : '')}>{ticked && <Check size={17} strokeWidth={3} />}</span>}
      <span className="date">{day && <><span>{DAYS[d.getDay()].slice(0, 3)}</span><b>{d.getDate()}</b></>}</span>
      <span className="grow">
        <strong className="two">{heading(e) || e.songs[0]?.title || e.place?.name?.split(',')[0] || t('Tanpa tajuk', 'Untitled')}</strong>
        {titleOf(e) && e.text && <span className="lines soft">{e.text}</span>}
        <span className="small soft cut">{clock(e.at)}{e.mood != null && ` ${MOODS[e.mood].face}`}{e.place?.name && `, ${e.place.name.split(',')[0]}`}</span>
        {e.tags.length > 0 && <span className="tags">{e.tags.slice(0, 3).map((t) => <i key={t} style={{ background: tagColor(t) }}>{t}</i>)}</span>}
      </span>
      {pics[0] && <span className="shot"><Pic m={pics[0]} />{extra > 0 && <em>+{extra}</em>}</span>}
    </button>
  );
});

const Cards = ({ list, open }: Props) => <div className="cards">{byDay(list, (e, first) => <div key={e.id}><DayMark at={e.at} again={!first} /><EntryCard e={e} onClick={() => open(e)} /></div>)}</div>;
const RowsList = ({ list, open }: Props) => <div className="rowlist">{byDay(list, (e, first) => <EntryRow key={e.id} e={e} day={first} onClick={() => open(e)} />)}</div>;

/** The same list for every layout while entries are being ticked. */
export const TickList = ({ list, ticked, flip }: { list: Entry[]; ticked: Set<string>; flip: (id: string) => void }) => <div className="rowlist">{byDay(list, (e, first) => <EntryRow key={e.id} e={e} day={first} ticked={ticked.has(e.id)} onClick={() => flip(e.id)} />)}</div>;

const Line = ({ list, open }: Props) => (
  <div className="line">
    {byDay(list, (e, first) => {
      const pic = visuals(e)[0];
      return (
        <div key={e.id}>
          {first && <DayMark at={e.at} />}
          <div className="stop">
            <span className="knot">{e.mood != null ? MOODS[e.mood].face : <i style={{ background: skyCss(e.at) }} />}</span>
            <span className="small soft">{clock(e.at)}{e.place?.name && `, ${e.place.name.split(',')[0]}`}</span>
            <button className="card" onClick={() => open(e)}>
              <span className="grow"><strong>{heading(e) || t('Tanpa tajuk', 'Untitled')}</strong>{titleOf(e) && e.text && <span className="lines soft">{e.text}</span>}{!!e.songs.length && <span className="small soft cut">♪ {e.songs[0].title}</span>}</span>
              {pic && <span className="shot"><Pic m={pic} /></span>}
            </button>
          </div>
        </div>
      );
    })}
  </div>
);

const Tiles = ({ list, open }: Props) => (
  <div className="entrytiles">
    {list.map((e) => {
      const pics = visuals(e);
      const d = new Date(e.at);
      return (
        <button key={e.id} style={{ background: skyCss(e.at) }} onClick={() => open(e)} aria-label={`${heading(e)} ${longDate(e.at)}`}>
          {pics[0] ? <Pic m={pics[0]} /> : <span className="said">{heading(e)}</span>}
          <b>{d.getDate()} {MONTHS[d.getMonth()].slice(0, 3)}</b>
          {pics.length > 1 && <em>{pics.length}</em>}
        </button>
      );
    })}
  </div>
);

export const EntryList = ({ layout, ...p }: Props & { layout: Layout }) => (layout === 'line' ? <Line {...p} /> : layout === 'rows' ? <RowsList {...p} /> : layout === 'tiles' ? <Tiles {...p} /> : <Cards {...p} />);

const Leaf = memo(({ e }: { e: Entry }) => {
  const pics = visuals(e);
  const d = new Date(e.at);
  return (
    <>
      {pics[0] ? (
        <div className="top"><img src={src.full(pics[0])} alt="" draggable={false} onError={(x) => { x.currentTarget.src = src.thumb(pics[0]); }} /><Stuck items={e.stickers} /></div>
      ) : <div className="top bare" style={{ background: skyCss(e.at) }}><Stuck items={e.stickers} /></div>}
      <div className="ink">
        <div className="stamp"><b>{d.getDate()}</b><span>{MONTHS[d.getMonth()]} {d.getFullYear()}<br />{weekday(e.at)}, {clock(e.at)}</span>{e.mood != null && <i>{MOODS[e.mood].face}</i>}</div>
        {titleOf(e) && <h3>{titleOf(e)}</h3>}
        <p>{e.text || e.place?.name}</p>
        {pics.length > 1 && <div className="more">{pics.slice(1, 5).map((m) => <span key={m.id}><Pic m={m} /></span>)}</div>}
      </div>
    </>
  );
});

/** For phones that can't draw the 3D book: big pages in a fan. The strip underneath scrolls, and the pages follow it. */
export function Pages({ list, open }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const fan = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const pitch = 170;
  const place = () => {
    const now = (box.current?.scrollLeft ?? 0) / pitch;
    fan.current?.querySelectorAll<HTMLElement>('.leaf').forEach((el) => {
      const d = +el.dataset.i! - now;
      const side = Math.sign(d) * Math.min(1, Math.abs(d));
      const far = Math.max(0, Math.abs(d) - 1);
      el.style.transform = `translateX(${side * 58 + Math.sign(d) * far * 11}%) scale(${1 - 0.14 * Math.abs(side) - 0.05 * far}) rotate(${side * 5 + Math.sign(d) * far * 2}deg) rotateY(${side * -16}deg)`;
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      el.style.filter = `brightness(${1 - 0.22 * Math.min(2, Math.abs(d))})`;
    });
    setAt(Math.max(0, Math.min(list.length - 1, Math.round(now))));
  };
  useEffect(place, [at, list]);
  useEffect(() => { box.current?.scrollTo({ left: 0 }); }, [list.length]);
  const go = (i: number) => box.current?.scrollTo({ left: i * pitch, behavior: 'smooth' });
  const e = list[at];
  if (!e) return null;
  return (
    <div className="fanbox">
      <div className="fanroll" ref={box} onScroll={place}>
        <div style={{ width: `calc(100% + ${(list.length - 1) * pitch}px)`, height: '100%', position: 'relative' }}>
          <div className="fan" ref={fan}>
            {list.map((x, i) => Math.abs(i - at) < 5 && (
              <button key={x.id} data-i={i} className="leaf" aria-label={i === at ? t('Buka entri', 'Open entry') : heading(x) || longDate(x.at)} onClick={() => (i === at ? open(x) : go(i))}><Leaf e={x} /></button>
            ))}
          </div>
          {list.map((x, i) => <i key={x.id} className="snap" style={{ left: i * pitch }} />)}
        </div>
      </div>
      <div className="fanfoot">
        {list.length > 1 && <input type="range" className="seek" min={0} max={list.length - 1} value={at} aria-label={t('Pilih muka surat', 'Choose a page')} style={{ '--at': `${(at / (list.length - 1)) * 100}%` } as React.CSSProperties} onChange={(x) => box.current?.scrollTo({ left: +x.target.value * pitch })} />}
        <div className="row small soft"><span className="grow">{longDate(e.at)}</span><span>{t(`Muka ${at + 1} daripada ${list.length}`, `Page ${at + 1} of ${list.length}`)}</span></div>
      </div>
    </div>
  );
}
