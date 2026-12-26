import { ArrowLeft, Check, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { longDate } from '../lib/dates';
import { firstName, firsts, FIRSTS } from '../lib/firsts';
import { t } from '../lib/lang';
import { blankEntry, close, live, open, useApp, visuals } from '../lib/store';
import type { First, Kid } from '../lib/types';
import { Sheet } from '../ui/kit';
import { Pic } from '../ui/pieces';

const useKids = () => (useApp((s) => s.settings.kids) ?? []).filter((k) => k.name);

/** Most first times belong to the smallest one. */
const youngest = (all: Kid[]) => [...all].sort((a, b) => b.birth.localeCompare(a.birth))[0]?.id;

function KidBar({ kid, set, all }: { kid?: string; set: (id?: string) => void; all?: string }) {
  const kids = useKids();
  if (!kids.length) return null;
  return (
    <div className="often" style={{ paddingBottom: 12 }}>
      {all && <button type="button" className={'chip' + (!kid ? ' on' : '')} aria-pressed={!kid} onClick={() => set(undefined)}>{all}</button>}
      {kids.map((k) => <button type="button" key={k.id} className={'chip' + (kid === k.id ? ' on' : '')} aria-pressed={kid === k.id} onClick={() => set(k.id)}>{k.name}</button>)}
    </div>
  );
}

/** Marks an entry as a first time: whose, and of what. */
export function FirstSheet({ open: on, close: shut, first, set }: { open: boolean; close: () => void; first?: First; set: (f?: First) => void }) {
  const kids = useKids();
  const [who, setWho] = useState<string | undefined>(first ? first.kid : youngest(kids));
  const [v, setV] = useState('');
  const pick = (face: string, name: string) => { set({ face, name, kid: who }); setV(''); shut(); };
  return (
    <Sheet open={on} close={shut} title={t('Kali pertama', 'First time')}>
      <KidBar kid={who} all={t('Aku sendiri', 'Me')} set={(id) => { setWho(id); if (first) set({ ...first, kid: id }); }} />
      <form className="row" style={{ paddingBottom: 6 }} onSubmit={(x) => { x.preventDefault(); if (v.trim()) pick('⭐', v.trim()); }}>
        <input className="field" placeholder={t('Tulis sendiri', 'Write your own')} aria-label={t('Kali pertama apa', 'First time of what')} maxLength={60} value={v} onChange={(x) => setV(x.target.value)} />
        <button className="btn gold" disabled={!v.trim()}>{t('Tanda', 'Mark')}</button>
      </form>
      {FIRSTS.map((g) => (
        <div key={g.title} style={{ paddingTop: 12 }}>
          <p className="small soft" style={{ paddingBottom: 8 }}>{g.title}</p>
          <div className="often">{g.list.map(([face, name]) => <button type="button" key={name} className={'chip' + (first && firstName(first) === name ? ' on' : '')} onClick={() => pick(face, name)}>{face} {name}</button>)}</div>
        </div>
      ))}
      {first && <button className="option" style={{ color: 'var(--danger)', marginTop: 10 }} onClick={() => { set(undefined); shut(); }}><X size={19} /> {t('Buang tanda ni', 'Remove this mark')}</button>}
    </Sheet>
  );
}

export function Firsts() {
  const entries = useApp((s) => s.entries);
  const kids = useKids();
  const [kid, setKid] = useState<string>();
  const all = live(entries);
  const list = firsts(all, kid);
  const done = new Set(list.map((e) => firstName(e.first!)));
  const begin = (first: First) => {
    const e = blankEntry();
    e.first = first;
    open({ name: 'editor', entry: e, isNew: true });
  };
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><h2 className="grow">{t('Kali pertama', 'First times')}</h2></div>
      <div className="scroll">
        {kids.length > 0 && <KidBar kid={kid} set={setKid} all={t('Semua', 'All')} />}
        {!list.length && <p className="soft" style={{ padding: '4px 0 8px' }}>{t('Belum ada yang ditanda. Tekan satu di bawah untuk mula. Kalau dah lama jadi, tukar je tarikh entri tu.', 'Nothing marked yet. Tap one below to start. If it happened a while ago, just change the entry\'s date.')}</p>}
        <div className="firsts">
          {list.map((e, i) => {
            const who = kids.find((k) => k.id === e.first!.kid);
            return (
              <motion.button key={e.id} className="card once" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.05 }} onClick={() => open({ name: 'entry', id: e.id, list: list.map((x) => x.id) })}>
                <span className="medal">{e.first!.face}</span>
                <span className="grow"><strong>{firstName(e.first!)}</strong><br /><span className="small soft">{longDate(e.at)}</span>{who && <><br /><span className="small whose">{who.name}</span></>}</span>
                {visuals(e)[0] && <span className="shot"><Pic m={visuals(e)[0]} /></span>}
              </motion.button>
            );
          })}
        </div>
        {FIRSTS.map((g) => (
          <section key={g.title} style={{ paddingTop: 22 }}>
            <h3 style={{ paddingBottom: 10 }}>{g.title}</h3>
            <div className="often">
              {g.list.map(([face, name]) => done.has(name)
                ? <span key={name} className="chip" style={{ opacity: 0.55 }}><Check size={15} /> {name}</span>
                : <button key={name} className="chip" onClick={() => begin({ face, name, kid: g.own ? undefined : (kid ?? youngest(kids)) })}>{face} {name}</button>)}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
