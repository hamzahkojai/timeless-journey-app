import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { longDate } from '../lib/dates';
import { t } from '../lib/lang';
import { src } from '../lib/native';
import { close, heading, useApp, visuals } from '../lib/store';

const STAY = 4200;

/** Plays a book as a slow film, with the first song found in it. */
export function Story({ ids, title }: { ids: string[]; title: string }) {
  const entries = useApp((s) => s.entries);
  const shots = useMemo(() => ids.flatMap((id) => (entries[id] ? visuals(entries[id]).filter((m) => m.thumb).slice(0, 3).map((m) => ({ m, e: entries[id] })) : [])), []);
  const [i, setI] = useState(-1);
  const [held, setHeld] = useState(false);
  const music = useRef<HTMLAudioElement>(null);
  const song = useMemo(() => ids.map((id) => entries[id]?.songs[0]).find((s) => s && (s.media || s.preview)), []);
  const next = () => (i >= shots.length - 1 ? close() : setI(i + 1));
  useEffect(() => {
    if (held) return;
    const t = setTimeout(next, i < 0 ? 2000 : STAY);
    return () => clearTimeout(t);
  }, [i, held]);
  useEffect(() => { if (music.current) void music.current.play().catch(() => {}); }, []);
  const shot = shots[i];
  return (
    <div
      className="story" onPointerDown={() => setHeld(true)} onPointerCancel={() => setHeld(false)}
      onPointerUp={(e) => { setHeld(false); if ((e.target as HTMLElement).closest('button')) return; if (e.clientX < innerWidth * 0.3) setI(Math.max(0, i - 1)); else next(); }}
    >
      {song && <audio ref={music} src={song.media ? src.file(song.media) : song.preview} loop />}
      <AnimatePresence>
        <motion.div key={i} style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
          {shot ? (
            <>
              <img src={src.thumb(shot.m)} alt="" style={{ position: 'absolute', inset: -30, width: 'calc(100% + 60px)', height: 'calc(100% + 60px)', objectFit: 'cover', filter: 'blur(24px) brightness(.6)' }} />
              <motion.img
                src={shot.m.kind === 'video' ? src.thumb(shot.m) : src.full(shot.m)} alt=""
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: (shot.m.w ?? 1) > (shot.m.h ?? 1) ? 'contain' : 'cover' }}
                initial={{ scale: i % 2 ? 1.14 : 1.02, x: i % 2 ? -10 : 10 }} animate={{ scale: i % 2 ? 1.02 : 1.14, x: 0 }} transition={{ duration: STAY / 1000 + 1, ease: 'linear' }}
              />
              <div className="cap"><h2>{longDate(shot.e.at)}</h2><p style={{ paddingTop: 6 }}>{heading(shot.e) || shot.e.place?.name}</p></div>
            </>
          ) : <motion.h1 initial={{ y: 20 }} animate={{ y: 0 }} style={{ fontSize: '2.6rem', textAlign: 'center', padding: 30, color: '#f2c979' }}>{title}</motion.h1>}
        </motion.div>
      </AnimatePresence>
      <div className="bars">{shots.slice(0, 60).map((_, k) => <i key={k}>{k <= i && <motion.b initial={{ width: k === i ? '0%' : '100%' }} animate={{ width: '100%' }} transition={{ duration: k === i ? STAY / 1000 : 0, ease: 'linear' }} />}</i>)}</div>
      <button className="icon" onClick={close} aria-label={t('Tutup', 'Close')} style={{ position: 'absolute', zIndex: 5, right: 8, top: 'calc(var(--top) + 20px)' }}><X /></button>
    </div>
  );
}
