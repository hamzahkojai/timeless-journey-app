import { ChevronRight, Clapperboard, Disc3 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MONTHS, monthKey } from '../lib/dates';
import { t } from '../lib/lang';
import { live, open, useApp } from '../lib/store';
import type { Kind, Media } from '../lib/types';
import { Pic } from '../ui/pieces';
import { SongCard } from '../ui/Song';
import { useMore } from './BookView';

type Filter = 'all' | Kind | 'song';
const FILTERS: [Filter, string][] = [['all', t('Semua', 'All')], ['image', t('Gambar', 'Photos')], ['video', t('Video', 'Videos')], ['audio', t('Suara', 'Voice')], ['song', t('Lagu', 'Songs')]];

export function MediaView() {
  const entries = useApp((s) => s.entries);
  const [f, setF] = useState<Filter>('all');
  const list = useMemo(() => live(entries), [entries]);
  const items = useMemo(() => list.flatMap((e) => e.media.filter((m) => f === 'all' || m.kind === f).map((m) => ({ m, id: e.id, at: e.at }))), [list, f]);
  const songs = useMemo(() => list.flatMap((e) => e.songs.map((s, i) => ({ s, id: e.id, key: e.id + i }))), [list]);
  const { n, end } = useMore(items.length, 90);
  const groups = useMemo(() => {
    const g: { key: string; items: { m: Media; id: string }[] }[] = [];
    for (const x of items.slice(0, n)) {
      const key = monthKey(x.at);
      if (g[g.length - 1]?.key !== key) g.push({ key, items: [] });
      g[g.length - 1].items.push(x);
    }
    return g;
  }, [items, n]);
  const ids = list.map((e) => e.id);
  const kind = f === 'all' ? 'media' : FILTERS.find((x) => x[0] === f)![1].toLowerCase();

  return (
    <div className="tab">
      <div className="head"><h1>Media</h1></div>
      <div className="hscroll" style={{ padding: '0 18px 12px', flex: 'none' }}>
        {FILTERS.map(([id, name]) => <button key={id} className={'chip' + (f === id ? ' on' : '')} onClick={() => setF(id)}>{name}</button>)}
      </div>
      <div className="scroll tabbed">
        {f === 'song' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }}>
            {songs.length > 0 && <button className="card row" style={{ width: '100%', padding: 16 }} onClick={() => open({ name: 'songs' })}><Disc3 size={24} /><span className="grow"><strong>{t('Buka rak lagu', 'Open the record shelf')}</strong><br /><span className="small soft">{t('Tarik satu piring dan dengar', 'Pull out a record and listen')}</span></span><ChevronRight size={20} /></button>}
            {songs.map(({ s, id, key }) => <div key={key}><SongCard song={s} /><button className="small soft" style={{ padding: '8px 14px' }} onClick={() => open({ name: 'entry', id, list: ids })}>{t('Buka entri', 'Open entry')}</button></div>)}
          </div>
        ) : groups.map((g) => (
          <section key={g.key}>
            <div className="row" style={{ padding: '10px 0 8px' }}><h3 className="grow">{MONTHS[+g.key.slice(5) - 1]} {g.key.slice(0, 4)}</h3>{f !== 'audio' && <button className="chip small" onClick={() => open({ name: 'recap', month: g.key })}><Clapperboard size={16} /> {t('Buat video', 'Make a video')}</button>}</div>
            <div className="grid">
              {g.items.map(({ m, id }, i) => <div key={m.id} className={i === 0 && g.items.length > 5 ? 'big' : ''}><Pic m={m} onClick={() => open({ name: 'entry', id, list: ids })} /></div>)}
            </div>
          </section>
        ))}
        {!(f === 'song' ? songs.length : items.length) && (
          <div className="empty"><h2>{t(`Belum ada ${kind}`, `No ${kind} yet`)}</h2><p>{t('Semua yang kau masukkan dalam entri akan berkumpul di sini.', 'Everything you add to your entries gathers here.')}</p></div>
        )}
        <div ref={end} />
      </div>
    </div>
  );
}
