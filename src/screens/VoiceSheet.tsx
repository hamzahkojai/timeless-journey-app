import { Mic, Square } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { length } from '../lib/dates';
import { native, newId } from '../lib/native';
import { away } from '../lib/start';
import { fail } from '../lib/store';
import type { Media } from '../lib/types';
import { tidy } from '../lib/when';
import { Sheet } from '../ui/kit';
import { silence } from '../lib/sound';

const BARS = 40;

export function VoiceSheet({ open, close, done }: { open: boolean; close: () => void; done: (m: Media) => void }) {
  const [since, setSince] = useState(0);
  const [time, setTime] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const busy = useRef(false);

  useEffect(() => {
    if (!since) return;
    const t = setInterval(async () => {
      setTime(Date.now() - since);
      const { level } = await native.voiceLevel().catch(() => ({ level: 0 }));
      setLevels((l) => [...l.slice(1 - BARS), level]);
    }, 100);
    return () => clearInterval(t);
  }, [since]);

  const start = async () => {
    if (busy.current) return;
    busy.current = true;
    silence();
    away.on = true;
    try {
      await native.startVoice({ id: newId() });
      setLevels([]);
      setTime(0);
      setSince(Date.now());
    } catch (e) {
      fail(e);
    } finally {
      away.on = false;
      busy.current = false;
    }
  };
  const stop = async (keep: boolean) => {
    if (!since || busy.current) return;
    busy.current = true;
    setSince(0);
    try {
      const { media } = await native.stopVoice({ keep });
      if (media) done(tidy(media));
      else if (keep) fail('Rakaman terlalu pendek. Cuba lagi.');
    } catch (e) {
      fail(e);
    } finally {
      busy.current = false;
    }
  };
  // Leaving the sheet keeps the recording: losing a voice note is worse than an extra one.
  const shut = () => { void stop(true); close(); };

  return (
    <Sheet open={open} close={shut} title="Rakam suara">
      <div style={{ display: 'grid', justifyItems: 'center', gap: 18, paddingBottom: 10 }}>
        <div className="wave" style={{ height: 70, width: '100%', justifyContent: 'center' }} aria-hidden="true">
          {Array.from({ length: BARS }, (_, i) => <i key={i} className={since ? 'on' : ''} style={{ height: `${8 + 92 * Math.sqrt(levels[levels.length - BARS + i] ?? 0)}%`, transition: 'height .1s' }} />)}
        </div>
        <div style={{ font: '700 2rem var(--display)', fontVariantNumeric: 'tabular-nums' }}>{length(time)}</div>
        <motion.button
          onClick={() => { if (since) { void stop(true); close(); } else void start(); }} aria-label={since ? 'Siap rakam' : 'Mula rakam'} whileTap={{ scale: 0.92 }}
          animate={since ? { boxShadow: ['0 0 0 0px #d9775a80', '0 0 0 22px #d9775a00'] } : { boxShadow: '0 0 0 0px #d9775a00' }} transition={since ? { duration: 1.3, repeat: Infinity } : {}}
          style={{ width: 84, height: 84, borderRadius: 42, background: '#c75f42', color: '#fff', display: 'grid', placeItems: 'center' }}
        >{since ? <Square size={28} fill="currentColor" /> : <Mic size={34} />}</motion.button>
        {since ? <button className="btn small" style={{ background: 'none', color: 'var(--danger)' }} onClick={() => { void stop(false); close(); }}>Buang rakaman</button> : <p className="soft small">Tekan untuk mula. Panjang mana pun boleh.</p>}
      </div>
    </Sheet>
  );
}
