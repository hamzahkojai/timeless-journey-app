import { ArrowLeft, AudioLines, CalendarClock, Camera, Images, Mail, Mic, PenLine, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { bringIn } from '../lib/add';
import { longDate } from '../lib/dates';
import { after, birthdayAt, blank, daysTo, dayTime, dropLetter, newLetter, saveLetter, seal, sorted, stateOf, toWhom, wait } from '../lib/letters';
import { native } from '../lib/native';
import { pickFromGallery, shoot } from '../lib/start';
import { close, dropFiles, fail, open, toast, useApp } from '../lib/store';
import { join } from '../lib/talk';
import type { Letter } from '../lib/types';
import { ask, Sheet, useLayer } from '../ui/kit';
import { Pic, VoiceCard } from '../ui/pieces';
import { TalkSheet } from './TalkSheet';
import { VoiceSheet } from './VoiceSheet';

const NOTE = { draft: 'Belum dihantar', locked: '', here: 'Dah sampai, buka sekarang', read: '' };
export const go = (l: Letter) => open(stateOf(l) === 'draft' ? { name: 'write', id: l.id } : { name: 'letter', id: l.id });

/** The outside of a letter, all that can be seen until its day. */
export function Envelope({ l, small, onClick }: { l: Letter; small?: boolean; onClick: () => void }) {
  const state = stateOf(l);
  return (
    <button className={`envelope ${state}${small ? ' small' : ''}`} onClick={onClick}>
      <span className="flap" /><span className="wax">{state === 'read' ? '♡' : 'T'}</span>
      <span className="for"><strong className="cut">Untuk {toWhom(l)}</strong><span className="cut">{NOTE[state] || (state === 'read' ? `Dibuka ${longDate(l.openedAt!)}` : wait(l.day))}</span></span>
    </button>
  );
}

export function Letters() {
  const list = sorted(useApp((s) => s.letters));
  const part = (title: string, some: Letter[]) => some.length > 0 && (
    <section key={title} style={{ paddingTop: 18 }}>
      <h3 style={{ paddingBottom: 12 }}>{title}</h3>
      <div className="mailbox">{some.map((l, i) => <motion.div key={l.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.05 }}><Envelope l={l} onClick={() => go(l)} /></motion.div>)}</div>
    </section>
  );
  const of = (s: string) => list.filter((l) => stateOf(l) === s);
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button><h2 className="grow cut">Surat untuk masa depan</h2></div>
      <div className="scroll" style={{ paddingBottom: 'calc(var(--bottom) + 104px)' }}>
        {!list.length && <div className="empty"><Mail size={44} color="var(--gold)" /><h2>Belum ada surat</h2><p>Tulis untuk diri sendiri atau orang yang kau sayang. Surat tu terkunci sampai tarikh yang kau pilih.</p></div>}
        {part('Dah sampai', of('here'))}{part('Belum dihantar', of('draft'))}{part('Dalam perjalanan', of('locked'))}{part('Dah dibuka', of('read'))}
      </div>
      <button className="btn gold" style={{ position: 'absolute', left: 18, right: 18, bottom: 'calc(var(--bottom) + 18px)', minHeight: 56, borderRadius: 28, boxShadow: '0 8px 24px #0006' }} onClick={() => open({ name: 'write' })}><PenLine size={19} /> Tulis surat</button>
    </div>
  );
}

/** Which day to open on: a few usual ones, a birthday, or any other. */
export function DaySheet({ open: on, close: shut, day, set }: { open: boolean; close: () => void; day: string; set: (d: string) => void }) {
  const kids = (useApp((s) => s.settings.kids) ?? []).filter((k) => k.name);
  const pick = (d: string) => { set(d); shut(); };
  const soon: [string, string][] = [['1 bulan', after(1)], ['6 bulan', after(6)], ['1 tahun', after(12)], ['3 tahun', after(36)], ['5 tahun', after(60)], ['10 tahun', after(120)]];
  const chip = ([name, d]: [string, string]) => <button type="button" key={name} className={'chip' + (d === day ? ' on' : '')} onClick={() => pick(d)}>{name}</button>;
  return (
    <Sheet open={on} close={shut} title="Bila boleh dibuka?">
      <div className="often">{soon.map(chip)}</div>
      {kids.map((k) => {
        const ages = [5, 7, 10, 13, 16, 18, 21].flatMap((n): [string, string][] => { const d = birthdayAt(k, n); return d ? [[`${n} tahun`, d]] : []; }).slice(0, 5);
        return ages.length > 0 && <div key={k.id} style={{ paddingTop: 16 }}><p className="small soft cut" style={{ paddingBottom: 8 }}>Hari jadi {k.name}</p><div className="often">{ages.map(chip)}</div></div>;
      })}
      <label style={{ display: 'grid', gap: 8, padding: '18px 0 10px' }}><span className="small soft">Tarikh lain</span>
        <input className="field" type="date" aria-label="Tarikh lain" min={after(0, Date.now() + 864e5)} value={day} onChange={(e) => { if (/^\d{4}-/.test(e.target.value) && daysTo(e.target.value) > 0) set(e.target.value); }} />
      </label>
      <button className="btn gold wide" onClick={shut}>Okay</button>
    </Sheet>
  );
}

export function LetterWriter({ id }: { id?: string }) {
  const [l, setL] = useState<Letter>(() => (id && useApp.getState().letters[id]) || newLetter());
  const [panel, setPanel] = useState<'day' | 'voice' | 'talk'>();
  const [canTalk, setCanTalk] = useState(false);
  const [busy, setBusy] = useState(false);
  const kids = (useApp((s) => s.settings.kids) ?? []).filter((k) => k.name);
  const now = useRef(l);
  now.current = l;
  const done = useRef(false);
  const spoken = useRef('');
  const area = useRef<HTMLTextAreaElement>(null);
  const put = (p: Partial<Letter>) => setL((x) => ({ ...x, ...p }));
  const known = () => useApp.getState().letters[now.current.id];

  useEffect(() => { void native.canTalk().then((r) => setCanTalk(r.engine)).catch(() => {}); }, []);
  useEffect(() => { const a = area.current; if (a) { a.style.height = 'auto'; a.style.height = a.scrollHeight + 'px'; } }, [l.text]);
  // It is kept while being written, so nothing is lost if the phone closes the app.
  useEffect(() => {
    if (blank(l)) return;
    const t = setTimeout(() => { if (!done.current) void saveLetter(now.current).catch(() => {}); }, 500);
    return () => clearTimeout(t);
  }, [l]);

  const leave = async () => {
    done.current = true;
    close();
    if (!blank(now.current)) await saveLetter(now.current).then(() => toast('Surat disimpan, belum dihantar.'), fail);
    else if (known()) await dropLetter(now.current.id).catch(fail);
    else await dropFiles(now.current.media.map((m) => m.file)).catch(() => {});
  };
  useLayer(() => void leave());
  const add = async (job: Promise<Letter['media']>) => { const m = await job; if (m.length) setL((x) => ({ ...x, media: [...x.media, ...m] })); };
  const send = async () => {
    if (blank(l)) return toast('Tulis sesuatu dulu.');
    if (daysTo(l.day) < 1) return setPanel('day');
    const yes = await ask({ title: 'Tutup surat ni?', text: `Kau tak boleh baca atau ubah isinya sampai ${longDate(dayTime(l.day))}.`, options: [{ id: 'y', label: 'Tutup dan hantar', strong: true }] });
    if (!yes) return;
    done.current = true;
    setBusy(true);
    try {
      const allowed = await seal(now.current);
      close();
      toast(allowed ? `Dihantar. Sampai pada ${longDate(dayTime(l.day))}.` : 'Dihantar, tapi notifikasi app ni tertutup. Buka app masa hari tu.');
    } catch (e) {
      done.current = false;
      setBusy(false);
      fail(e);
    }
  };
  const pics = l.media.filter((m) => m.kind !== 'audio');
  const drop = (m: string) => put({ media: l.media.filter((x) => x.id !== m) });
  const tools: [string, typeof Camera, () => void][] = [
    ...(canTalk ? [['Cakap', AudioLines, () => { spoken.current = l.text; area.current?.blur(); setPanel('talk'); }] as [string, typeof Camera, () => void]] : []),
    ['Galeri', Images, () => void add(pickFromGallery().then(bringIn)).catch(fail)],
    ['Kamera', Camera, () => void add(shoot('image').then((m) => (m ? [m] : []))).catch(fail)],
    ['Suara', Mic, () => setPanel('voice')],
  ];
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={() => void leave()} aria-label="Tutup"><X /></button><h2 className="grow cut">Surat</h2><button className="btn gold small" disabled={busy} onClick={() => void send()}>Hantar</button></div>
      <div className="scroll" style={{ paddingBottom: 30 }}>
        <div className="letterpaper">
          <label className="row" style={{ gap: 8 }}><span style={{ fontWeight: 700 }}>Untuk</span><input className="grow" aria-label="Untuk" placeholder="aku" maxLength={40} value={l.to} onChange={(e) => put({ to: e.target.value })} /></label>
          {kids.length > 0 && !l.to && <div className="often">{kids.map((k) => <button key={k.id} className="chip small" onClick={() => put({ to: k.name })}>{k.name}</button>)}</div>}
          <textarea ref={area} aria-label="Isi surat" placeholder="Apa yang kau nak cakap?" rows={9} value={l.text} onChange={(e) => put({ text: e.target.value })} />
        </div>
        {pics.length > 0 && <div className="strip" style={{ padding: '14px 0 0' }}>{pics.map((m) => <div key={m.id}><Pic m={m} /><button className="zap" aria-label="Buang" onClick={() => drop(m.id)}><X size={14} /></button></div>)}</div>}
        <div style={{ display: 'grid', gap: 12, paddingTop: 14 }}>{l.media.filter((m) => m.kind === 'audio').map((m) => <VoiceCard key={m.id} m={m} end={<button className="icon" aria-label="Buang" onClick={() => drop(m.id)}><X size={18} /></button>} />)}</div>
        <button className="card row" style={{ width: '100%', padding: 16, marginTop: 14, gap: 14 }} onClick={() => setPanel('day')}>
          <CalendarClock size={22} color="var(--gold)" /><span className="grow"><strong>Buka pada {longDate(dayTime(l.day))}</strong><br /><span className="small soft">{wait(l.day)}</span></span><span className="small" style={{ color: 'var(--gold)' }}>Tukar</span>
        </button>
      </div>
      <div className="tools">{tools.map(([name, Icon, run]) => <button key={name} onClick={run}><Icon size={22} />{name}</button>)}</div>
      <DaySheet open={panel === 'day'} close={() => setPanel(undefined)} day={l.day} set={(day) => put({ day })} />
      <TalkSheet open={panel === 'talk'} close={() => setPanel(undefined)} heard={(piece) => setL((x) => ({ ...x, text: join(x.text, piece) }))} undo={() => put({ text: spoken.current })} />
      <VoiceSheet open={panel === 'voice'} close={() => setPanel(undefined)} done={(m) => setL((x) => ({ ...x, media: [...x.media, m] }))} />
    </div>
  );
}
