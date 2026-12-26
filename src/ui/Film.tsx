import { Pause, Play } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { length } from '../lib/dates';
import { t } from '../lib/lang';
import { silence } from '../lib/sound';

/** A video in the row of photos. It plays while it is the one on screen, and swipes away like a photo. */
export function Film({ url, poster, on, play, close }: { url: string; poster: string; on: boolean; play: () => void; close: () => void }) {
  const box = useRef<HTMLVideoElement>(null);
  const [going, setGoing] = useState(false);
  const [at, setAt] = useState(0);
  const [long, setLong] = useState(0);
  /** Some videos only play in the phone's own player. */
  const [bad, setBad] = useState(!url);
  const start = () => {
    silence();
    void box.current?.play().catch(() => {});
  };
  useEffect(() => {
    if (bad) return;
    if (!on) return box.current?.pause();
    start();
    const late = setTimeout(() => { if (!box.current?.readyState) setBad(true); }, 8000);
    const hide = () => { if (document.hidden) box.current?.pause(); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearTimeout(late);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [on, bad]);
  // Sound would go on for a moment after the screen has gone.
  useEffect(() => { const v = box.current; return () => v?.pause(); }, []);
  const seek = (t: number) => {
    if (box.current) box.current.currentTime = t;
    setAt(t);
  };
  return (
    <>
      <motion.div className="film" drag="y" dragSnapToOrigin dragMomentum={false} style={{ touchAction: 'pan-x' }} onDragEnd={(_, i) => Math.abs(i.offset.y) > 120 && close()} onTap={() => (bad ? play() : going ? box.current?.pause() : start())}>
        {bad ? poster && <img src={poster} alt="" draggable={false} onError={(e) => { e.currentTarget.hidden = true; }} /> : (
          <video
            ref={box} src={url} poster={poster || undefined} playsInline preload="auto" disablePictureInPicture
            onPlay={() => setGoing(true)} onPause={() => setGoing(false)} onEnded={() => seek(0)} onError={() => { setGoing(false); setBad(true); }}
            onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              // Sound without a picture means the web view can't read this kind of video.
              if (!e.currentTarget.videoWidth) return setBad(true);
              setLong(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0);
            }}
          />
        )}
        {!going && <span className="play"><Play size={30} fill="currentColor" /></span>}
      </motion.div>
      {!bad && on && (
        <div className="reel">
          <button className="icon" onClick={() => (going ? box.current?.pause() : start())} aria-label={going ? t('Berhenti', 'Pause') : t('Main video', 'Play video')}>{going ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</button>
          <span>{length(at * 1000)}</span>
          <input type="range" className="seek" min={0} max={long || 1} step={0.05} value={Math.min(at, long || 1)} aria-label={t('Bahagian video', 'Video position')} style={{ '--at': `${long ? (at / long) * 100 : 0}%` } as CSSProperties} onChange={(e) => seek(+e.target.value)} />
          <span>{length(long * 1000)}</span>
        </div>
      )}
    </>
  );
}
