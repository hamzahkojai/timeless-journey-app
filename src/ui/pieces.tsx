import { Maximize2, Music, Pause, Play, Video } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { PATTERNS, artSvg } from '../lib/art';
import { clock, length, skyCss } from '../lib/dates';
import { amount, t } from '../lib/lang';
import { src } from '../lib/native';
import { MOODS } from '../lib/prompts';
import { silence, toggle, useSound } from '../lib/sound';
import { packUrl } from '../lib/stickers';
import { titleOf, visuals } from '../lib/store';
import type { Book, Entry, Media, PhotoShape, Placed } from '../lib/types';

export function StuckBody({ p }: { p: Placed }) {
  if (p.type === 'art') return <div dangerouslySetInnerHTML={{ __html: artSvg(p.ref) }} />;
  if (p.type === 'pack') return <img className="packed" src={packUrl(p.ref)} alt="" draggable={false} />;
  if (p.type === 'emoji') return <div className="emoji">{p.ref}</div>;
  if (p.type === 'text') return <div className="say" style={{ color: p.color ?? '#fff', textShadow: p.color === '#1a2c40' ? '0 0 4px #fffa' : '0 1px 5px #0009' }}>{p.ref}</div>;
  if (!p.media) return null;
  // A GIF only moves when the original is shown.
  const url = /\.gif$/i.test(p.media.file) ? src.file(p.media) : src.thumb(p.media);
  if (p.shape === 'heart') {
    return (
      <svg viewBox="0 0 100 92" width="100%" style={{ display: 'block' }}>
        <clipPath id={'h' + p.id}><path d="M50 88C6 58 4 32 16 18c11-12 27-8 34 7 7-15 23-19 34-7 12 14 10 40-34 70Z" /></clipPath>
        <path d="M50 92C2 60 0 32 13 15 25 2 43 6 50 19 57 6 75 2 87 15c13 17 11 45-37 77Z" fill="#fffdf7" />
        <image href={url} width="100" height="92" preserveAspectRatio="xMidYMid slice" clipPath={`url(#h${p.id})`} />
      </svg>
    );
  }
  return <div className={'photo ' + (p.shape ?? 'print')}><img src={url} alt="" draggable={false} /></div>;
}

const SHAPES: [PhotoShape, string][] = [['print', 'Polaroid'], ['cut', t('Asal', 'Original')], ['heart', t('Hati', 'Heart')], ['circle', t('Bulat', 'Circle')], ['stamp', t('Setem', 'Stamp')]];
/** Shown under the page while a photo sticker is chosen. */
export const ShapeBar = ({ p, set }: { p?: Placed; set: (s: PhotoShape) => void }) =>
  p?.type === 'photo' ? <div className="hscroll shapes">{SHAPES.map(([id, n]) => <button key={id} className={'chip' + ((p.shape ?? 'print') === id ? ' on' : '')} onClick={() => set(id)}>{n}</button>)}</div> : null;

export const stuckStyle = (p: Placed) => ({ left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: `translate(-50%, -50%) rotate(${p.r}deg) scale(${p.s})` });

export const Stuck = ({ items }: { items: Placed[] }) =>
  items.length ? (
    <div className="layer">
      {items.map((p) => <div key={p.id} className={'stuck' + (p.type === 'text' ? ' text' : '')} style={stuckStyle(p)}><StuckBody p={p} /></div>)}
    </div>
  ) : null;

export const Cover = memo(({ book, bare }: { book: Pick<Book, 'name' | 'cover'>; bare?: boolean }) => {
  const c = book.cover;
  return (
    <div className="cover" style={{ background: c.color }}>
      {c.photo ? <img src={src.full(c.photo)} alt="" /> : (
        <svg viewBox="0 0 148 200" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ position: 'absolute' }} dangerouslySetInnerHTML={{ __html: PATTERNS[c.pattern]?.svg ?? '' }} />
      )}
      {!bare && <Stuck items={c.items} />}
      {!bare && !c.items.some((i) => i.type === 'text') && <div className="title">{book.name}</div>}
    </div>
  );
});

export const Pic = ({ m, more, onClick }: { m: Media; more?: number; onClick?: () => void }) => {
  const url = src.thumb(m);
  const [gone, setGone] = useState(false);
  const inner = (
    <>
      {url && !gone ? <img src={url} alt="" loading="lazy" decoding="async" onError={() => setGone(true)} /> : (
        <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: skyCss(m.at ?? 0), color: '#fff' }}>{m.kind === 'video' ? <Video /> : <Music />}</span>
      )}
      {m.kind === 'video' && <span className="tag"><Play size={11} fill="currentColor" />{length(m.duration)}</span>}
      {m.kind === 'audio' && <span className="tag">{length(m.duration)}</span>}
      {!!more && <span className="more">+{more}</span>}
    </>
  );
  return onClick ? <button className="pic" onClick={onClick} aria-label={m.kind === 'video' ? 'Video' : m.kind === 'audio' ? t('Suara', 'Voice') : t('Gambar', 'Photo')}>{inner}</button> : <span className="pic">{inner}</span>;
};

export const EntryCard = memo(({ e, onClick }: { e: Entry; onClick: () => void }) => {
  const pics = visuals(e);
  const voice = e.media.filter((m) => m.kind === 'audio').length;
  const extra = [voice && amount(voice, 'suara', 'voice note'), e.songs.length && e.songs[0].title, e.links.length && amount(e.links.length, 'link', 'link')].filter(Boolean).join(', ');
  return (
    <button className="card entry" onClick={onClick}>
      {!!pics.length && (
        <div style={{ position: 'relative' }}>
          <div className={`mosaic n${Math.min(3, pics.length)}`}>
            {pics.slice(0, 3).map((m, i) => <Pic key={m.id} m={m} more={i === 2 ? pics.length - 3 : 0} />)}
          </div>
        </div>
      )}
      <div className="body">
        <div className="row small soft" style={{ gap: 7, paddingBottom: 5 }}>
          <span style={{ width: 10, height: 10, borderRadius: 5, background: skyCss(e.at), flex: 'none' }} />
          <span style={{ whiteSpace: 'nowrap' }}>{clock(e.at)}</span>
          {e.place?.name && <span className="cut">{e.place.name.split(',')[0]}</span>}
          <span className="grow" />
          {e.first && <span aria-label={t('Kali pertama', 'First time')}>{e.first.face}</span>}
          {e.fav && <span aria-label={t('Kegemaran', 'Favourite')} style={{ color: 'var(--clay)' }}>♥</span>}
          {e.mood != null && <span aria-label={MOODS[e.mood].name}>{MOODS[e.mood].face}</span>}
        </div>
        {titleOf(e) && <h3 style={{ paddingBottom: 4 }}>{titleOf(e)}</h3>}
        {e.text && <p className="words">{e.text}</p>}
        {extra && <p className="small soft cut" style={{ paddingTop: 7 }}>{extra}</p>}
      </div>
    </button>
  );
});

export function VoiceCard({ m, end }: { m: Media; end?: React.ReactNode }) {
  const url = src.file(m);
  const on = useSound((s) => s.on && s.url === url);
  const at = useSound((s) => (s.url === url ? s.at : 0));
  useEffect(() => () => silence(url), [url]);
  const bars = 34;
  return (
    <div className="song">
      <button className="icon" style={{ background: 'var(--gold)', color: 'var(--on-gold)' }} onClick={() => toggle(url)} aria-label={on ? t('Berhenti', 'Pause') : t('Main suara', 'Play voice note')}>
        {on ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
      </button>
      <div className="grow wave" aria-hidden="true">
        {Array.from({ length: bars }, (_, i) => (
          <i key={i} className={on && i / bars <= at ? 'on' : ''} style={{ height: `${28 + 72 * Math.abs(Math.sin(i * 1.7 + m.id.charCodeAt(m.id.length - 1)) * Math.cos(i * 0.45))}%` }} />
        ))}
      </div>
      <span className="small soft" style={{ fontVariantNumeric: 'tabular-nums' }}>{length(m.duration)}</span>
      {end}
    </div>
  );
}

/** The big picture at the top of an entry. Without one, it shows the sky at that hour. */
export function Hero({ e, onMedia, children }: { e: Entry; onMedia?: (m: Media) => void; children?: React.ReactNode }) {
  const pics = visuals(e);
  const [at, setAt] = useState(0);
  const slides = useRef<HTMLDivElement>(null);
  const first = pics[0]?.id;
  useEffect(() => {
    slides.current?.scrollTo({ left: 0 });
    setAt(0);
  }, [first]);
  return (
    <div className={'hero' + (!pics.length && !children && !e.stickers.length ? ' bare' : '')} style={{ background: pics.length ? undefined : skyCss(e.at) }}>
      {!!pics.length && (
        <div className="slides" ref={slides} onScroll={(ev) => setAt(Math.round(ev.currentTarget.scrollLeft / ev.currentTarget.clientWidth))}>
          {pics.map((m, i) => (
            <button key={m.id} className="slide" onClick={() => onMedia?.(m)} aria-label={m.kind === 'video' ? t('Main video', 'Play video') : t('Gambar', 'Photo')}>
              {Math.abs(i - at) < 2 && (
                <>
                  <img className="blur" src={src.thumb(m)} alt="" />
                  <img className="main" src={m.kind === 'video' ? src.thumb(m) : src.full(m)} alt="" draggable={false} style={{ objectFit: (m.w ?? 1) / (m.h ?? 1) > 0.68 && (m.w ?? 1) / (m.h ?? 1) < 1.05 ? 'cover' : 'contain' }} />
                  {m.kind === 'video' && <span className="play"><Play size={30} fill="currentColor" /></span>}
                </>
              )}
              {i === 0 && !children && <Stuck items={e.stickers} />}
            </button>
          ))}
        </div>
      )}
      {!pics.length && !children && <Stuck items={e.stickers} />}
      {children}
      {children && onMedia && pics[at] && <button className="icon open" onClick={() => onMedia(pics[at])} aria-label={pics[at].kind === 'video' ? t('Main video', 'Play video') : t('Besarkan gambar', 'Enlarge photo')}>{pics[at].kind === 'video' ? <Play size={20} fill="currentColor" /> : <Maximize2 size={19} />}</button>}
      {pics.length > 1 && pics.length < 13 && <div className="dots">{pics.map((m, i) => <i key={m.id} className={i === at ? 'on' : ''} />)}</div>}
      {pics.length >= 13 && <span className="pic" style={{ position: 'static' }}><span className="tag">{at + 1}/{pics.length}</span></span>}
    </div>
  );
}
