import { AudioLines, Download, Square, Wifi } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { bytes, length } from '../lib/dates';
import { t } from '../lib/lang';
import { native } from '../lib/native';
import { silence } from '../lib/sound';
import { away } from '../lib/start';
import { fail } from '../lib/store';
import { join } from '../lib/talk';
import { getVoice, readVoice, stopVoice, useVoice, VOICE } from '../lib/voice';
import { ask, Sheet } from '../ui/kit';

const BARS = 40;
type Step = 'idle' | 'listening' | 'writing';

/** What Cakap needs first: one download, that can stop and go on. */
function VoiceFile() {
  const { getting, done, free, online } = useVoice();
  const start = async () => {
    await readVoice();
    const now = useVoice.getState();
    if (!now.online) return fail(t('Tak ada internet sekarang.', 'No internet right now.'));
    let paid = false;
    if (!now.free) {
      const how = await ask({ title: t('Tak guna Wi-Fi sekarang', 'You\'re not on Wi-Fi'), text: t(`Download ni ${bytes(VOICE - now.done)} dan akan guna data kau.`, `This download is ${bytes(VOICE - now.done)} and will use your mobile data.`), options: [{ id: 'wait', label: t('Tunggu Wi-Fi', 'Wait for Wi-Fi'), strong: true }, { id: 'paid', label: t('Guna data', 'Use mobile data') }] });
      if (how !== 'paid') return;
      paid = true;
    }
    await getVoice(paid);
  };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, paddingBottom: 10 }}>
      <p>{t('Cakap perlukan fail suara dulu. Download', 'Talk needs its voice file first. Download')} <strong>{bytes(VOICE)}</strong>{t(', sekali je. Lepas siap dia ambil 175 MB dalam telefon, dan Cakap jalan tanpa internet.', ', just once. After that it takes 175 MB on your phone, and Talk works without internet.')}</p>
      {(getting || done > 0) && (
        <div role="status" style={{ display: 'grid', gap: 8 }}>
          <div className="row"><strong className="grow">{getting ? (done >= VOICE ? t('Tengah semak fail…', 'Checking the file…') : t('Tengah download…', 'Downloading…')) : t('Berhenti sekejap', 'Paused')}</strong><span className="small soft" style={{ fontVariantNumeric: 'tabular-nums' }}>{bytes(done)} / {bytes(VOICE)}</span></div>
          <div className="meter" style={{ margin: 0 }}><i style={{ width: `${(done / VOICE) * 100}%` }} /></div>
          {getting && <span className="small soft">{t('Kau boleh sambung menulis, tapi jangan tutup app. Kalau terputus, boleh sambung balik.', 'You can keep writing, but don\'t close the app. If it\'s interrupted, you can pick up where it stopped.')}</span>}
        </div>
      )}
      {getting ? <button className="btn wide" onClick={stopVoice}>{t('Berhenti dulu', 'Pause')}</button> : (
        <button className="btn gold wide" style={{ minHeight: 54, borderRadius: 27 }} onClick={() => void start().catch(fail)}><Download size={19} /> {done > 0 ? t('Sambung', 'Resume') : 'Download'}</button>
      )}
      {!getting && <p className="small soft row" style={{ gap: 8 }}><Wifi size={16} style={{ flex: 'none' }} /> {free ? t('Wi-Fi dah ada.', 'You\'re on Wi-Fi.') : online ? t('Sekarang guna data. Elok tunggu Wi-Fi.', 'You\'re on mobile data. Better to wait for Wi-Fi.') : t('Tak ada internet sekarang.', 'No internet right now.')}</p>}
    </div>
  );
}

/** Speech to text. Each piece goes into the story as soon as it is heard, so nothing waits for the end. */
export function TalkSheet({ open, close, heard, undo }: { open: boolean; close: () => void; heard: (piece: string) => void; undo: () => void }) {
  const ready = useVoice((v) => v.ready);
  const [step, setStep] = useState<Step>('idle');
  const [since, setSince] = useState(0);
  const [time, setTime] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [text, setText] = useState('');
  const at = useRef(step);
  at.current = step;
  const got = useRef('');
  const dropped = useRef(false);
  const busy = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const last = useRef({ heard, close });
  last.current = { heard, close };

  useEffect(() => {
    const subs = [
      native.addListener('heard', (h) => {
        if (dropped.current) return;
        got.current = join(got.current, h.text);
        setText(got.current);
        last.current.heard(h.text);
      }),
      native.addListener('talked', ({ error }) => {
        const mine = !dropped.current;
        setStep('idle');
        if (error) fail(error);
        else if (mine && !got.current) fail(t('Tak dengar apa-apa. Cuba cakap dekat sikit dengan telefon.', 'Didn\'t hear anything. Try speaking closer to the phone.'));
        else if (mine) last.current.close();
      }),
    ];
    return () => {
      // The page is gone, so there is nowhere left to write.
      if (at.current !== 'idle') void native.stopTalk({ keep: false });
      subs.forEach((s) => void s.then((x) => x.remove()));
    };
  }, []);

  useEffect(() => {
    if (step !== 'listening') return;
    const t = setInterval(async () => {
      setTime(Date.now() - since);
      const { level } = await native.voiceLevel().catch(() => ({ level: 0 }));
      setLevels((l) => [...l.slice(1 - BARS), level]);
    }, 100);
    return () => clearInterval(t);
  }, [step, since]);
  useEffect(() => { end.current?.scrollTo({ top: end.current.scrollHeight, behavior: 'smooth' }); }, [text]);
  useEffect(() => { if (open) void readVoice().catch(fail); }, [open]);
  useEffect(() => { if (open && at.current === 'idle') { got.current = ''; setText(''); setTime(0); setLevels([]); } }, [open]);

  const start = async () => {
    if (busy.current) return;
    busy.current = true;
    silence();
    away.on = true;
    try {
      dropped.current = false;
      got.current = '';
      setText('');
      await native.startTalk();
      setLevels([]);
      setTime(0);
      setSince(Date.now());
      setStep('listening');
    } catch (e) {
      fail(e);
    } finally {
      away.on = false;
      busy.current = false;
    }
  };
  const stop = () => { setStep('writing'); void native.stopTalk({ keep: true }).catch(fail); };
  const drop = () => {
    dropped.current = true;
    void native.stopTalk({ keep: false }).catch(fail);
    undo();
    close();
  };
  // Closing while it still writes would leave words behind: the sheet closes by itself when they are all in.
  const shut = () => { if (step === 'listening') stop(); else if (step === 'idle') close(); };

  return (
    <Sheet open={open} close={shut} title={ready === false ? t('Sediakan Cakap', 'Set up Talk') : t('Cakap je, aku tulis', 'Just talk, I\'ll write')}>
      {ready === false ? <VoiceFile /> : <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', justifyItems: 'center', gap: 16, paddingBottom: 10 }}>
        <div ref={end} aria-live="polite" style={{ width: '100%', maxHeight: '30vh', minHeight: 96, overflowY: 'auto', padding: '14px 16px', borderRadius: 18, background: 'var(--raise)', lineHeight: 1.55 }}>
          {text || <span className="soft">{step === 'idle' ? t('Cakap macam biasa, campur English pun boleh. Lepas siap, kau boleh betulkan tulisan tu.', 'Talk the way you normally do, in Malay mixed with English. You can fix the text afterwards.') : step === 'listening' ? t('Tengah dengar. Tulisan keluar setiap kali kau berhenti sekejap.', 'Listening. Text appears each time you pause.') : t('Tengah tulis…', 'Writing…')}</span>}
        </div>
        <div className="wave" style={{ height: 52, width: '100%', justifyContent: 'center' }} aria-hidden="true">
          {Array.from({ length: BARS }, (_, i) => <i key={i} className={step === 'listening' ? 'on' : ''} style={{ height: `${8 + 92 * Math.sqrt(step === 'listening' ? levels[levels.length - BARS + i] ?? 0 : 0)}%`, transition: 'height .1s' }} />)}
        </div>
        <div className="row" style={{ gap: 14, minHeight: 84 }}>
          {step === 'writing' ? <div role="status" style={{ textAlign: 'center' }}><strong>{t('Tulis yang terakhir…', 'Writing the last part…')}</strong><br /><span className="small soft">{t('Tunggu sekejap, jangan tutup app.', 'One moment, don\'t close the app.')}</span></div> : (
            <motion.button
              onClick={() => (step === 'listening' ? stop() : void start())} aria-label={step === 'listening' ? t('Siap cakap', 'Finish talking') : t('Mula cakap', 'Start talking')} whileTap={{ scale: 0.92 }}
              animate={step === 'listening' ? { boxShadow: ['0 0 0 0px #f2c97980', '0 0 0 22px #f2c97900'] } : { boxShadow: '0 0 0 0px #f2c97900' }} transition={step === 'listening' ? { duration: 1.3, repeat: Infinity } : {}}
              style={{ width: 84, height: 84, borderRadius: 42, background: '#f2c979', color: '#1a2434', display: 'grid', placeItems: 'center' }}
            >{step === 'listening' ? <Square size={28} fill="currentColor" /> : <AudioLines size={34} />}</motion.button>
          )}
        </div>
        {step === 'idle' ? <p className="soft small">{t('Suara tak keluar dari telefon kau.', 'Your voice never leaves your phone.')}</p> : (
          <div className="row" style={{ gap: 16 }}><span style={{ fontVariantNumeric: 'tabular-nums' }}>{length(time)}</span><button className="btn small" style={{ background: 'none', color: 'var(--danger)' }} onClick={drop}>{t('Buang', 'Discard')}</button></div>
        )}
      </div>}
    </Sheet>
  );
}
