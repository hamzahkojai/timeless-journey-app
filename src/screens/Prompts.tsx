import { ArrowLeft, Check, CirclePlus, PenLine, Plus, Search, Shuffle, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { t } from '../lib/lang';
import { ALL_PROMPTS, answered, PACKS, question } from '../lib/prompts';
import { begin } from '../lib/start';
import { close, fail, live, nextQuestion, saveSettings, useApp } from '../lib/store';
import { Switch, useLayer } from '../ui/kit';
import { useMore } from './BookView';

export function Prompts({ pack: first }: { pack?: string }) {
  const s = useApp((x) => x.settings);
  const entries = useApp((x) => x.entries);
  const mine = s.myPrompts;
  const off = s.packsOff ?? [];
  const [pack, setPack] = useState(first ?? 'hari');
  const [q, setQ] = useState('');
  useLayer(() => setQ(''), !!q);
  const [v, setV] = useState('');
  const p = PACKS.find((x) => x.id === pack);
  const now = question(s.asked?.turn ?? 0, mine, off);
  const done = useMemo(() => answered(live(entries)), [entries]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = words.length ? [...mine, ...ALL_PROMPTS].filter((x) => words.every((w) => x.toLowerCase().includes(w))) : (p?.prompts ?? mine);
  const { n, end } = useMore(list.length, 60);
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><h2 className="grow">{t('Soalan', 'Questions')}</h2><span className="small soft" style={{ paddingRight: 8 }}>{(ALL_PROMPTS.length + mine.length).toLocaleString('en')} {t('soalan', 'questions')}</span></div>
      <div className="scroll">
        <div className="question" style={{ marginBottom: 16 }}>
          <motion.h2 key={now} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} style={{ paddingRight: 0 }}>{now}</motion.h2>
          <div className="row" style={{ gap: 8 }}><button className="btn small ink" onClick={() => begin('write', undefined, now)}><PenLine size={16} /> {t('Jawab', 'Answer')}</button><button className="btn small pale" onClick={() => nextQuestion(true)}><Shuffle size={16} /> {t('Soalan lain', 'Another question')}</button></div>
        </div>
        <label className="field row"><Search size={19} /><input placeholder={t('Cari soalan, contohnya rain', 'Search questions, for example rain')} aria-label={t('Cari soalan', 'Search questions')} value={q} onChange={(e) => setQ(e.target.value)} />{q && <button aria-label={t('Kosongkan', 'Clear')} onClick={() => setQ('')}><X size={18} /></button>}</label>
        {!words.length && (
          <div className="hscroll packs">
            <button className={'chip' + (pack === 'mine' ? ' on' : '')} onClick={() => setPack('mine')}>💛 {t('Soalan sendiri', 'My own')}</button>
            {PACKS.map((x) => <button key={x.id} className={'chip' + (pack === x.id ? ' on' : '')} onClick={() => setPack(x.id)}>{x.face} {x.name}</button>)}
          </div>
        )}
        {!words.length && !p && (
          <form className="row" style={{ padding: '4px 0 10px' }} onSubmit={(e) => { e.preventDefault(); const t = v.trim(); if (t) { saveSettings({ myPrompts: [t, ...mine.filter((x) => x !== t)] }).catch(fail); setV(''); } }}>
            <input className="field" placeholder={t('Tulis soalan kau', 'Write your own question')} aria-label={t('Soalan baru', 'New question')} maxLength={140} value={v} onChange={(e) => setV(e.target.value)} />
            <button className="icon" style={{ background: 'var(--gold)', color: 'var(--on-gold)' }} aria-label={t('Tambah', 'Add')} disabled={!v.trim()}><Plus /></button>
          </form>
        )}
        {!words.length && p && (
          <div className="row" style={{ padding: '2px 0 8px' }}><span className="grow small soft">{p.about}. {t('Masukkan dalam soalan harian?', 'Include in the daily question?')}</span><Switch label={t(`Guna ${p.name} dalam soalan harian`, `Use ${p.name} in the daily question`)} on={!off.includes(p.id)} set={(on) => saveSettings({ packsOff: on ? off.filter((x) => x !== p.id) : [...off, p.id] }).catch(fail)} /></div>
        )}
        <div className="asklist">
          {list.slice(0, n).map((x) => (
            <div key={x} className="row">
              <button className="grow" onClick={() => begin('write', undefined, x)}>{x}</button>
              {!p && !words.length ? <button className="icon" aria-label={t('Buang soalan', 'Remove question')} onClick={() => saveSettings({ myPrompts: mine.filter((y) => y !== x) }).catch(fail)}><X size={18} /></button>
                : <button className="icon" aria-label={done.has(x) ? t('Dah dijawab, tulis lagi', 'Already answered, write again') : t('Jawab soalan ni', 'Answer this question')} onClick={() => begin('write', undefined, x)}>{done.has(x) ? <Check size={20} color="var(--gold)" /> : <CirclePlus size={21} />}</button>}
            </div>
          ))}
        </div>
        <div ref={end} />
        {!list.length && <p className="soft" style={{ padding: '16px 0' }}>{words.length ? t('Tak ada soalan dengan perkataan tu.', 'No questions with that word.') : t('Soalan yang kau tulis akan keluar juga dalam soalan harian dan peringatan.', 'Questions you write will also show up as daily questions and in reminders.')}</p>}
      </div>
    </div>
  );
}
