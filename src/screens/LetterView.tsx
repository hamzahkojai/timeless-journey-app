import { ArrowLeft, BookHeart, CalendarClock, Lock, MoreVertical, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { longDate } from '../lib/dates';
import { dayTime, dropLetter, entryOf, keepAsEntry, saveLetter, stateOf, tellPhone, toWhom, wait } from '../lib/letters';
import { native } from '../lib/native';
import { outside } from '../lib/start';
import { close, fail, open, toast, useApp } from '../lib/store';
import { ask, Sheet } from '../ui/kit';
import { Pic, VoiceCard } from '../ui/pieces';
import { Viewer } from '../ui/Viewer';
import { DaySheet } from './Letters';

/** A letter: shut until its day, then opened with a tap. */
export function LetterView({ id }: { id: string }) {
  const l = useApp((s) => s.letters[id]);
  const entries = useApp((s) => s.entries);
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const [breaking, setBreaking] = useState(false);
  const [zoom, setZoom] = useState<number>();
  if (!l) return null;
  const state = stateOf(l);
  const pics = l.media.filter((m) => m.kind !== 'audio');
  const entry = entryOf(l, entries);
  const unseal = () => {
    setBreaking(true);
    setTimeout(() => void saveLetter({ ...l, openedAt: Date.now() }).then(() => tellPhone()).catch((e) => { setBreaking(false); fail(e); }), 1100);
  };
  const remove = async () => {
    setMenu(false);
    if (!(await ask({ title: 'Buang surat ni?', text: 'Surat ni hilang terus, tak masuk tong sampah.', options: [{ id: 'y', label: 'Buang surat' }] }))) return;
    close();
    await dropLetter(id).catch(fail);
  };
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button><h2 className="grow cut">{state === 'read' ? `Untuk ${toWhom(l)}` : 'Surat'}</h2><button className="icon" onClick={() => setMenu(true)} aria-label="Lagi"><MoreVertical size={21} /></button></div>
      {state === 'read' ? (
        <motion.div className="scroll" initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }} style={{ paddingBottom: 'calc(var(--bottom) + 30px)' }}>
          <div className="letterpaper read">
            <span className="small" style={{ opacity: 0.7 }}>{longDate(l.sealedAt ?? l.createdAt)}</span>
            <strong className="dear">Untuk {toWhom(l)},</strong>
            {l.text && <p>{l.text}</p>}
          </div>
          {pics.length > 0 && <div className="tiles" style={{ marginTop: 16 }}>{pics.map((m, i) => <Pic key={m.id} m={m} onClick={() => setZoom(i)} />)}</div>}
          <div style={{ display: 'grid', gap: 12, paddingTop: 16 }}>
            {l.media.filter((m) => m.kind === 'audio').map((m) => <VoiceCard key={m.id} m={m} />)}
            <button className="btn wide" onClick={() => (entry ? open({ name: 'entry', id: entry.id, list: [entry.id] }) : void keepAsEntry(l).then(() => toast('Surat dah masuk dalam jurnal.'), fail))}><BookHeart size={19} /> {entry ? 'Tengok dalam jurnal' : 'Masukkan dalam jurnal'}</button>
          </div>
        </motion.div>
      ) : (
        <div className="shut">
          <div className={'bigletter' + (breaking ? ' breaking' : '')}>
            <span className="inside" /><span className="body" /><span className="flap" /><span className="wax">T</span>
          </div>
          <h2>Untuk {toWhom(l)}</h2>
          {state === 'here' ? <>
            <p className="soft">Kau tulis pada {longDate(l.sealedAt!)}.</p>
            <button className="btn gold" style={{ minHeight: 56, borderRadius: 28, padding: '0 38px' }} disabled={breaking} onClick={unseal}>Buka surat</button>
          </> : <>
            <p className="soft"><Lock size={15} style={{ verticalAlign: -2 }} /> Boleh dibuka {longDate(dayTime(l.day))}</p>
            <strong className="until">{wait(l.day)}</strong>
          </>}
        </div>
      )}
      <AnimatePresence>{zoom != null && <Viewer all={pics} first={zoom} play={(m) => void outside(() => native.playVideo({ file: m.file }))} close={() => setZoom(undefined)} />}</AnimatePresence>
      <Sheet open={menu} close={() => setMenu(false)} title="Surat ni">
        {state === 'locked' && <button className="option" onClick={() => { setMenu(false); setMoving(true); }}><CalendarClock size={20} /> Tukar tarikh buka</button>}
        <button className="option" style={{ color: 'var(--danger)' }} onClick={() => void remove()}><Trash2 size={20} /> Buang</button>
      </Sheet>
      <DaySheet open={moving} close={() => setMoving(false)} day={l.day} set={(day) => void saveLetter({ ...l, day }).then(() => tellPhone()).catch(fail)} />
    </div>
  );
}
