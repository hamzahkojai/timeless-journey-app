import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { t } from '../lib/lang';
import { labelColor } from '../lib/tint';
import type { Song } from '../lib/types';
import { Arm, Art, artOf, Sleeve } from './Song';

/** How long after a record is picked its needle touches down, in milliseconds. */
export const NEEDLE = 1350;

/**
 * A song's cover comes up from `from` (where it stood, measured from the middle of the stage), turns to face you,
 * and lets its record slide out. The needle rests on the record while `on`.
 */
export function Turntable({ song, on, from, onTap }: { song: Song; on: boolean; from: { x: number; y: number; scale: number }; onTap?: () => void }) {
  const art = artOf(song);
  const [out, setOut] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOut(true), 620);
    return () => clearTimeout(t);
  }, []);
  return (
    <motion.div className={`deck${out ? ' out' : ''}${on ? ' on' : ''}`} exit={{ opacity: 0, scale: 0.86, y: 70, transition: { duration: 0.26, ease: 'easeIn' } }}>
      <div className="disc"><div className="record spin">{art ? <Art url={art} /> : <span className="noart" style={{ background: labelColor(song.title) }} />}</div><i className="shine" /></div>
      <Arm />
      <motion.div
        className="jacketbox"
        initial={{ x: from.x, y: from.y, scale: from.scale, rotateY: 56 }}
        animate={{ x: [from.x, from.x, 0], y: [from.y, from.y - 70, 0], scale: [from.scale, from.scale * 1.12, 1], rotateY: [56, 46, 0] }}
        transition={{ duration: 0.72, times: [0, 0.3, 1], ease: ['easeOut', [0.3, 0.9, 0.3, 1]] }}
      >
        <button className="jacket" onClick={onTap} aria-label={t(`Simpan balik ${song.title}`, `Put ${song.title} back`)}><Sleeve song={song} /></button>
      </motion.div>
    </motion.div>
  );
}
