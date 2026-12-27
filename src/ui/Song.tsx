import { ChevronDown, ExternalLink, Pause, Play, SkipBack, Sparkles } from 'lucide-react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { listen, TOO_LONG, type Listened } from '../lib/chorus';
import { length } from '../lib/dates';
import { t } from '../lib/lang';
import { native, src } from '../lib/native';
import { play, seek, silence, toggle, useSound } from '../lib/sound';
import { fail, useApp } from '../lib/store';
import { inkOn, labelColor } from '../lib/tint';
import type { Song, SongLook } from '../lib/types';
import { useLayer } from './kit';

export const LOOKS: [SongLook, string][] = [['compact', 'Compact'], ['vinyl', t('Vinil', 'Vinyl')], ['cd', 'CD'], ['tape', t('Kaset', 'Cassette')], ['wash', 'Wash'], ['album', 'Album']];
export const artOf = (s: Song) => s.art ?? (s.media?.thumb ? src.thumb(s.media) : '');
export const urlOf = (s: Song) => (s.media ? src.file(s.media) : (s.preview ?? ''));

export const Art = ({ url }: { url: string }) => (url ? <img src={url} alt="" draggable={false} /> : <span className="noart" />);
/** The front of a song's sleeve. One without a cover gets a plain sleeve in its own colour, with its name on it. */
export function Sleeve({ song }: { song: Song }) {
  const art = artOf(song);
  if (art) return <Art url={art} />;
  const color = labelColor(song.title);
  return <span className="plainsleeve" style={{ background: color, color: inkOn(color) }}><b>{song.title}</b>{song.artist && <small>{song.artist}</small>}</span>;
}
export const Arm = () => <svg className="arm" viewBox="0 0 40 70"><circle cx="30" cy="9" r="8" fill="#c9d2dc" /><circle cx="30" cy="9" r="4" fill="#5b6977" /><path d="M30 9v34L18 58" fill="none" stroke="#dfe6ed" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><path d="m21 53-8 9 5 4 7-9Z" fill="#f2c979" /></svg>;

/** The song as an object. It is drawn in shares of its own width, so one drawing serves the card and the player. */
export function Look({ look, art, on, title }: { look: SongLook; art: string; on: boolean; title?: string }) {
  return (
    <div className={`look ${look === 'compact' || look === 'wash' ? 'album' : look}${on ? ' on' : ''}`} aria-hidden="true">
      {look === 'vinyl' && (
        <>
          <div className="slip"><div className="record spin"><Art url={art} /></div><i className="shine" /></div>
          <div className="sleeve"><Art url={art} /></div>
          {title && <Arm />}
        </>
      )}
      {look === 'cd' && <div className="cdisc spin"><Art url={art} /><i className="rainbow" /><i className="hub" /></div>}
      {(look === 'album' || look === 'compact' || look === 'wash') && <div className="sleeve"><Art url={art} /><span className="bars"><i /><i /><i /><i /></span></div>}
      {look === 'tape' && (
        <svg viewBox="0 0 100 64" className="cassette">
          <rect width="100" height="64" rx="5" fill="#efe3cd" /><rect x="1.5" y="1.5" width="97" height="61" rx="4" fill="#2b3a4b" />
          <rect x="7" y="6" width="86" height="42" rx="3" fill="#fff8ea" />
          {art ? <image href={art} x="7" y="17" width="86" height="25" preserveAspectRatio="xMidYMid slice" /> : <><path d="M7 20h86v7H7Z" fill="#d9775a" /><path d="M7 27h86v7H7Z" fill="#f2c979" /><path d="M7 34h86v7H7Z" fill="#4c80c4" /></>}
          {title && <text x="11" y="13.5" fontSize="5.5" fontWeight="700" fill="#2b3a4b">{title.length > 26 ? title.slice(0, 25) + '…' : title}</text>}
          <rect x="22" y="21" width="56" height="18" rx="9" fill="#16212e" />
          {[33, 67].map((x) => (
            <g key={x} className="reel spin"><circle cx={x} cy="30" r="7" fill="#fff8ea" /><circle cx={x} cy="30" r="3.2" fill="#16212e" />{[0, 60, 120].map((r) => <path key={r} d={`M${x} 23.500v3M${x} 33.500v3`} stroke="#16212e" strokeWidth="1.8" transform={`rotate(${r} ${x} 30)`} />)}</g>
          ))}
          <rect x="42" y="25" width="16" height="10" rx="1.5" fill="#6b4a35" />
          <path d="M22 62.500 26 51h48l4 11.500Z" fill="#1d2937" /><circle cx="34" cy="57" r="1.8" fill="#efe3cd" /><circle cx="66" cy="57" r="1.8" fill="#efe3cd" />
        </svg>
      )}
    </div>
  );
}

const Notes = ({ n = 4 }: { n?: number }) => <span className="notes" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ '--i': i, '--n': n } as CSSProperties}>{i % 2 ? '♫' : '♪'}</i>)}</span>;

export function PlayButton({ url, big, start }: { url: string; big?: boolean; start?: number }) {
  const s = useSound();
  const mine = s.url === url;
  const on = mine && s.on;
  return (
    <button className={'playbtn' + (big ? ' big' : '') + (on && s.wait ? ' wait' : '')} onClick={() => toggle(url, start)} aria-label={on ? t('Berhenti', 'Pause') : t('Main', 'Play')}>
      {!big && <svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" />{(on || (mine && s.at > 0)) && <circle cx="22" cy="22" r="20" pathLength={1} strokeDasharray={`${on && s.wait ? 0.25 : mine ? s.at : 0} 2`} className="done" />}</svg>}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={on ? 'on' : 'off'} initial={{ scale: 0.3, rotate: -60, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.3, opacity: 0 }} transition={{ duration: 0.18 }}>
          {on ? <Pause size={big ? 30 : 17} fill="currentColor" strokeWidth={big ? 1 : 2} /> : <Play size={big ? 30 : 17} fill="currentColor" style={{ marginLeft: big ? 4 : 2 }} />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

/** The song fills the screen: the record slides out, the tape turns, and the colours come from its cover. */
function Player({ song, look, setLook, close }: { song: Song; look: SongLook; setLook?: (l: SongLook) => void; close: () => void }) {
  useLayer(close);
  const url = urlOf(song), art = artOf(song);
  const s = useSound();
  const drag = useDragControls();
  const on = s.on && s.url === url;
  const at = s.url === url ? s.at : 0;
  return (
    <motion.div
      className="player" role="dialog" aria-label={song.title} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}
      drag="y" dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.7 }} onDragEnd={(_, i) => (i.offset.y > 120 || i.velocity.y > 700) && close()}
    >
      {art && <img className={'haze' + (on ? ' on' : '')} src={art} alt="" />}
      <div className="bar"><button className="icon" onClick={close} aria-label={t('Tutup pemain', 'Close player')}><ChevronDown /></button><span className="grow" />{song.url && <button className="icon" aria-label={t('Buka lagu penuh', 'Open the full song')} onClick={() => native.openLink({ url: song.url! }).catch(fail)}><ExternalLink size={20} /></button>}</div>
      <div className="stagebox" onPointerDown={(e) => drag.start(e)}>
        <AnimatePresence mode="popLayout">
          <motion.div key={look} className="giant" initial={{ scale: 0.5, opacity: 0, rotate: -14, y: 40 }} animate={{ scale: 1, opacity: 1, rotate: 0, y: 0 }} exit={{ scale: 0.7, opacity: 0, rotate: 12 }} transition={{ type: 'spring', stiffness: 210, damping: 19, delay: 0.08 }}>
            <Look look={look} art={art} on={on} title={song.title} />
            {on && <Notes n={7} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <motion.div className="desk" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.18 }}>
        <div><h2>{song.title}</h2>{song.artist && <p className="soft">{song.artist}</p>}</div>
        {url ? (
          <>
            <div>
              <input className="seek" type="range" min={0} max={1} step={0.001} value={at} aria-label={t('Kedudukan lagu', 'Song position')} style={{ '--at': `${at * 100}%` } as CSSProperties} onChange={(e) => s.url === url && seek(+e.target.value)} />
              <div className="row small soft"><span className="grow">{song.media ? t('Lagu sendiri', 'My own song') : t('Pratonton 30 saat', '30-second preview')}</span>{s.url === url && s.left > 0 && <span style={{ fontVariantNumeric: 'tabular-nums' }}>-{length(s.left * 1000)}</span>}</div>
            </div>
            <PlayButton url={url} big start={song.start} />
          </>
        ) : <p className="soft">{t('Lagu ni tak ada bunyi untuk dimainkan.', 'This song has no sound to play.')}</p>}
        {setLook && (
          <div className="looks">
            {LOOKS.map(([id, name]) => <button key={id} className={look === id ? 'on' : ''} aria-pressed={look === id} onClick={() => setLook(id)}><Look look={id} art={art} on={look === id && on} /><span>{name}</span></button>)}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

/** Chips under a song, so its style can be changed right on the page. */
export const LookBar = ({ song, set }: { song: Song; set: (l: SongLook) => void }) => {
  const fallback = useApp((s) => s.settings.songLook);
  const now = song.look ?? fallback ?? 'vinyl';
  return <div className="hscroll lookbar" role="group" aria-label={t('Gaya lagu', 'Song style')}>{LOOKS.map(([id, n]) => <button key={id} className={'chip' + (now === id ? ' on' : '')} aria-pressed={now === id} onClick={() => set(id)}>{n}</button>)}</div>;
};

/** Where the song starts: the bars show how loud it is, and dragging picks another spot. */
export function StartBar({ song, set }: { song: Song; set: (start: number) => void }) {
  const url = urlOf(song);
  const [ear, setEar] = useState<Listened | 'bad'>();
  const whole = (song.media?.duration ?? 0) / 1000;
  const start = song.start ?? 0;
  const at = useSound((s) => (s.url === url ? s.at : 0));
  useEffect(() => {
    let off = false;
    if (whole * 1000 > TOO_LONG) setEar('bad');
    else listen(url).then((r) => !off && setEar(r)).catch(() => !off && setEar('bad'));
    return () => { off = true; };
  }, [url]);
  const go = (to: number) => {
    set(to);
    silence(url);
    play(url, to);
  };
  const best = ear && ear !== 'bad' ? ear : undefined;
  if (!whole) return null;
  return (
    <div className="startbar">
      <div className="row small"><span className="grow">{t('Mula di', 'Starts at')} <b>{length(start * 1000)}</b></span>{!ear && <span className="soft">{t('Mendengar lagu…', 'Listening to the song…')}</span>}</div>
      <div className={'sound' + (ear ? '' : ' wait')}>
        {(best?.wave ?? Array<number>(72).fill(0.35)).map((v, i, l) => <i key={i} className={i / l.length < start / whole - 0.007 ? '' : i / l.length <= at ? 'past' : 'in'} style={{ height: `${12 + v * 88}%` }} />)}
        <span className="mark" style={{ left: `${(start / whole) * 100}%` }} />
        <input type="range" min={0} max={Math.max(1, whole - 5)} step={0.5} value={start} aria-label={t('Mula lagu di', 'Start the song at')} style={{ width: `${(1 - 5 / whole) * 100}%` }} onChange={(e) => set(+e.target.value)} onPointerUp={(e) => go(+e.currentTarget.value)} />
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button className="chip" disabled={!best} onClick={() => best && go(best.start)}><Sparkles size={15} /> {t('Part best', 'Best part')}</button>
        <button className="chip" onClick={() => go(0)}><SkipBack size={15} /> {t('Dari awal', 'From the start')}</button>
      </div>
    </div>
  );
}

/** A song on a page, in the style that was picked. It plays right here; its name opens the big player, unless `still`. */
export function SongCard({ song, end, still, setLook }: { song: Song; end?: ReactNode; still?: boolean; setLook?: (l: SongLook) => void }) {
  const fallback = useApp((s) => s.settings.songLook);
  const [big, setBig] = useState(false);
  const url = urlOf(song), art = artOf(song);
  const on = useSound((s) => s.on && s.url === url);
  const look = still ? 'compact' : (song.look ?? fallback ?? 'vinyl');
  useEffect(() => () => silence(url), [url]);
  const face = <button className="face" onClick={() => url && toggle(url, song.start)} aria-label={on ? t('Berhenti', 'Pause') : t('Dengar', 'Listen')}><Look look={look} art={art} on={on} title={look === 'compact' || look === 'wash' ? undefined : song.title} />{on && <Notes />}</button>;
  const name = (
    <div className="grow" onClick={still ? undefined : () => setBig(true)}>
      <div className="run"><b>{song.title}</b></div>
      <div className="cut small soft">{song.artist ?? (song.media ? t('Lagu sendiri', 'My own song') : '')}</div>
    </div>
  );
  return (
    <div className={`song tune as-${look}${on ? ' on' : ''}`}>
      {look === 'wash' && art && <img className="washing" src={art} alt="" />}
      {face}{name}{url && <PlayButton url={url} start={song.start} />}{end}
      {createPortal(<AnimatePresence>{big && <Player song={song} look={look} setLook={setLook} close={() => setBig(false)} />}</AnimatePresence>, document.querySelector('.app') ?? document.body)}
    </div>
  );
}
