import { ArrowLeft, BookHeart, CalendarClock, Lock, MoreVertical, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { longDate } from '../lib/dates';
import { t } from '../lib/lang';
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
    if (!(await ask({ title: t('Buang surat ni?', 'Delete this letter?'), text: t('Surat ni hilang terus, tak masuk tong sampah.', 'It will be gone for good. Letters don\'t go to the trash.'), options: [{ id: 'y', label: t('Buang surat', 'Delete letter') }] }))) return;
    close();
    await dropLetter(id).catch(fail);
  };
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><h2 className="grow cut">{state === 'read' ? t(`Untuk ${toWhom(l)}`, `For ${toWhom(l)}`) : t('Surat', 'Letter')}</h2><button className="icon" onClick={() => setMenu(true)} aria-label={t('Lagi', 'More')}><MoreVertical size={21} /></button></div>
      {state === 'read' ? (
        <motion.div className="scroll" initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }} style={{ paddingBottom: 'calc(var(--bottom) + 30px)' }}>
          <div className="letterpaper read">
            <span className="small" style={{ opacity: 0.7 }}>{longDate(l.sealedAt ?? l.createdAt)}</span>
            <strong className="dear">{t('Untuk', 'For')} {toWhom(l)},</strong>
            {l.text && <p>{l.text}</p>}
          </div>
          {pics.length > 0 && <div className="tiles" style={{ marginTop: 16 }}>{pics.map((m, i) => <Pic key={m.id} m={m} onClick={() => setZoom(i)} />)}</div>}
          <div style={{ display: 'grid', gap: 12, paddingTop: 16 }}>
            {l.media.filter((m) => m.kind === 'audio').map((m) => <VoiceCard key={m.id} m={m} />)}
            <button className="btn wide" onClick={() => (entry ? open({ name: 'entry', id: entry.id, list: [entry.id] }) : void keepAsEntry(l).then(() => toast(t('Surat dah masuk dalam jurnal.', 'The letter is in your journal.')), fail))}><BookHeart size={19} /> {entry ? t('Tengok dalam jurnal', 'See it in the journal') : t('Masukkan dalam jurnal', 'Add to the journal')}</button>
          </div>
        </motion.div>
      ) : (
        <div className="shut">
          <div className={'bigletter' + (breaking ? ' breaking' : '')}>
            <span className="inside" /><span className="body" /><span className="flap" /><span className="wax">T</span>
          </div>
          <h2>{t('Untuk', 'For')} {toWhom(l)}</h2>
          {state === 'here' ? <>
            <p className="soft">{t('Kau tulis pada', 'You wrote this on')} {longDate(l.sealedAt!)}.</p>
            <button className="btn gold" style={{ minHeight: 56, borderRadius: 28, padding: '0 38px' }} disabled={breaking} onClick={unseal}>{t('Buka surat', 'Open the letter')}</button>
          </> : <>
            <p className="soft"><Lock size={15} style={{ verticalAlign: -2 }} /> {t('Boleh dibuka', 'Opens on')} {longDate(dayTime(l.day))}</p>
            <strong className="until">{wait(l.day)}</strong>
          </>}
        </div>
      )}
      <AnimatePresence>{zoom != null && <Viewer all={pics} first={zoom} play={(m) => void outside(() => native.playVideo({ file: m.file }))} close={() => setZoom(undefined)} />}</AnimatePresence>
      <Sheet open={menu} close={() => setMenu(false)} title={t('Surat ni', 'This letter')}>
        {state === 'locked' && <button className="option" onClick={() => { setMenu(false); setMoving(true); }}><CalendarClock size={20} /> {t('Tukar tarikh buka', 'Change the opening date')}</button>}
        <button className="option" style={{ color: 'var(--danger)' }} onClick={() => void remove()}><Trash2 size={20} /> {t('Buang', 'Delete')}</button>
      </Sheet>
      <DaySheet open={moving} close={() => setMoving(false)} day={l.day} set={(day) => void saveLetter({ ...l, day }).then(() => tellPhone()).catch(fail)} />
    </div>
  );
}
