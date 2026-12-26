import { Delete, Fingerprint } from 'lucide-react';
import { motion, useAnimationControls } from 'motion/react';
import { useEffect, useState } from 'react';
import icon from '../assets/icon.webp';
import { t } from '../lib/lang';
import { hashPin } from '../lib/lock';
import { native } from '../lib/native';
import { away } from '../lib/start';

export function Keypad({ title, onFull, finger, logo }: { title: string; onFull: (pin: string) => Promise<boolean> | boolean; finger?: () => void; logo?: boolean }) {
  const [pin, setPin] = useState('');
  const shake = useAnimationControls();
  const press = async (n: string) => {
    if (pin.length >= 4) return;
    const next = pin + n;
    setPin(next);
    if (next.length < 4) return;
    if (!(await onFull(next))) await shake.start({ x: [0, -14, 14, -9, 9, 0], transition: { duration: 0.4 } });
    setPin('');
  };
  return (
    <>
      {logo && <img src={icon} alt="" width={88} height={88} style={{ borderRadius: 24 }} />}
      <h2>{title}</h2>
      <motion.div className="pins" animate={shake} role="status" aria-label={t(`${pin.length} daripada 4`, `${pin.length} of 4`)}>{[0, 1, 2, 3].map((i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}</motion.div>
      <div className="keys">
        {[...'123456789'].map((n) => <button key={n} onClick={() => press(n)}>{n}</button>)}
        {finger ? <button className="bare" onClick={finger} aria-label={t('Cap jari', 'Fingerprint')}><Fingerprint size={30} /></button> : <span />}
        <button onClick={() => press('0')}>0</button>
        <button className="bare" onClick={() => setPin(pin.slice(0, -1))} aria-label={t('Padam', 'Delete')}><Delete size={26} /></button>
      </div>
    </>
  );
}

export function Lock({ pin, open }: { pin: { salt: string; hash: string; finger: boolean }; open: () => void }) {
  const finger = async () => {
    away.on = true;
    const r = await native.fingerprint().catch(() => ({ ok: false }));
    away.on = false;
    if (r.ok) open();
  };
  useEffect(() => { if (pin.finger) void finger(); }, []);
  return (
    <motion.div className="lock" exit={{ opacity: 0, scale: 1.08 }} transition={{ duration: 0.25 }}>
      <Keypad logo title={t('Masukkan PIN', 'Enter your PIN')} finger={pin.finger ? finger : undefined} onFull={async (p) => {
        const ok = (await hashPin(p, pin.salt)) === pin.hash;
        if (ok) open();
        return ok;
      }} />
    </motion.div>
  );
}
