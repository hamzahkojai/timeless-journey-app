import { ArrowLeft, Clapperboard, FolderInput, Images, ListChecks, PenLine, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MONTHS, monthKey } from '../lib/dates';
import { begin } from '../lib/start';
import { close, fail, live, moveEntries, open, toast, saveSettings, useApp, visuals } from '../lib/store';
import type { Entry } from '../lib/types';
import { Book3D } from '../ui/Book3D';
import { useLayer } from '../ui/kit';
import { EntryList, LAYOUTS, Pages, TickList } from '../ui/Layouts';
import { MoveSheet } from './MoveSheet';

export function useMore(total: number, step = 30) {
  const [n, setN] = useState(step);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!end.current || n >= total) return;
    const o = new IntersectionObserver((x) => x[0].isIntersecting && setN((v) => v + step), { rootMargin: '900px' });
    o.observe(end.current);
    return () => o.disconnect();
  }, [n, total]);
  return { n, end, setN };
}

export function BookView({ bookId }: { bookId: string }) {
  const entries = useApp((s) => s.entries);
  const book = useApp((s) => s.books[bookId]);
  const [finding, setFinding] = useState(false);
  const [q, setQ] = useState('');
  useLayer(() => { setFinding(false); setQ(''); }, finding);
  const [picking, setPicking] = useState(false);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [moving, setMoving] = useState(false);
  const many = useApp((s) => Object.keys(s.books).length > 1);
  const stopPicking = () => { setPicking(false); setTicked(new Set()); };
  useLayer(stopPicking, picking);
  const [fav, setFav] = useState(false);
  const [month, setMonth] = useState<string>();
  const all = useMemo(() => live(entries, bookId), [entries, bookId]);
  const months = useMemo(() => [...new Set(all.map((e) => monthKey(e.at)))], [all]);
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((e) => {
      if (fav && !e.fav) return false;
      if (month && monthKey(e.at) !== month) return false;
      if (!words.length) return true;
      const text = [e.title, e.text, e.prompt, e.place?.name, e.place?.address, ...e.tags, ...e.songs.map((s) => `${s.title} ${s.artist ?? ''}`)].join(' ').toLowerCase();
      return words.every((w) => text.includes(w.replace(/^#/, '')));
    });
  }, [all, q, fav, month]);
  const [flat, setFlat] = useState(false);
  const layout = useApp((x) => x.settings.layout) ?? 'cards';
  const { n, end } = useMore(shown.length, layout === 'tiles' ? 60 : 30);
  const part = useMemo(() => shown.slice(0, n), [shown, n]);
  const ids = useMemo(() => shown.map((e) => e.id), [shown]);
  const scenes = useMemo(() => shown.filter((e) => visuals(e).length), [shown]);
  if (!book) return null;
  const flip = (id: string) => setTicked((t) => { const n = new Set(t); if (!n.delete(id)) n.add(id); return n; });
  const whole = shown.length > 0 && shown.every((e) => ticked.has(e.id));
  const pick = () => { if (!many) return toast('Buat satu lagi buku dulu, baru boleh pindahkan entri.'); setFinding(false); setQ(''); setPicking(true); };
  const show = (e: Entry) => open({ name: 'entry', id: e.id, list: ids });

  return (
    <div className="screen">
      {picking ? (
        <div className="bar">
          <button className="icon" onClick={stopPicking} aria-label="Batal pilih"><X /></button>
          <div className="grow"><h2 className="cut">{ticked.size ? `${ticked.size} dipilih` : 'Pilih entri'}</h2><span className="small soft cut">{book.name}</span></div>
          <button className="btn small" onClick={() => setTicked(whole ? new Set() : new Set(shown.map((e) => e.id)))}>{whole ? 'Kosongkan' : 'Pilih semua'}</button>
        </div>
      ) : <div className="bar">
        <button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button>
        {finding ? (
          <input className="grow field" style={{ minHeight: 44, padding: '8px 14px' }} autoFocus placeholder="Cari perkataan, tempat, tag atau lagu" value={q} onChange={(e) => setQ(e.target.value)} />
        ) : (
          <div className="grow"><h2 className="cut">{book.name}</h2><span className="small soft">{all.length} entri</span></div>
        )}
        <button className="icon" aria-label={finding ? 'Tutup carian' : 'Cari'} onClick={() => { setFinding(!finding); setQ(''); }}>{finding ? <X /> : <Search />}</button>
        {!finding && scenes.length > 0 && (
          <button className="icon" aria-label="Main tayangan" onClick={() => open({ name: 'story', ids: scenes.slice(0, 60).map((e) => e.id).reverse(), title: book.name })}><Clapperboard /></button>
        )}
        {!finding && all.length > 0 && <button className="icon" aria-label="Pilih entri untuk dipindahkan" onClick={pick}><ListChecks /></button>}
      </div>}
      {all.length > 0 && (
        <div className="hscroll" style={{ padding: '4px 18px 10px', flex: 'none' }}>
          <button className={'chip' + (!fav && !month ? ' on' : '')} onClick={() => { setFav(false); setMonth(undefined); }}>Semua</button>
          <button className={'chip' + (fav ? ' on' : '')} onClick={() => setFav(!fav)}>Kegemaran</button>
          {months.map((m) => (
            <button key={m} className={'chip' + (month === m ? ' on' : '')} onClick={() => setMonth(month === m ? undefined : m)}>{MONTHS[+m.slice(5) - 1]} {m.slice(0, 4)}</button>
          ))}
        </div>
      )}
      {!!all.length && !picking && (
        <div className="layouts" role="group" aria-label="Susunan">
          {LAYOUTS.map(([id, name, Icon]) => <button key={id} className={layout === id ? 'on' : ''} aria-pressed={layout === id} onClick={() => saveSettings({ layout: id }).catch(fail)}><Icon size={18} />{layout === id && <span>{name}</span>}</button>)}
        </div>
      )}
      {layout === 'pages' && !picking && shown.length > 0 ? (flat ? <Pages list={shown} open={show} /> : <Book3D list={shown} book={book} open={show} fail={() => setFlat(true)} />) : (
        <div className="scroll" style={{ paddingBottom: 'calc(var(--bottom) + 104px)' }}>
          {!all.length && (
            <div className="empty">
              <h2>Muka surat pertama</h2>
              <p>Tulis sikit, atau masukkan gambar lama. Tarikhnya ikut gambar.</p>
            </div>
          )}
          {!!all.length && !shown.length && <div className="empty"><p>Tak jumpa apa-apa untuk pilihan ni.</p></div>}
          {picking ? <TickList list={part} ticked={ticked} flip={flip} /> : <EntryList layout={layout} list={part} open={show} />}
          <div ref={end} />
        </div>
      )}
      <div className="row" style={{ position: 'absolute', left: 18, right: 18, bottom: 'calc(var(--bottom) + 18px)', gap: 10 }}>
        {picking ? <button className="btn gold grow" disabled={!ticked.size} style={{ minHeight: 56, borderRadius: 28, boxShadow: '0 8px 24px #0006' }} onClick={() => setMoving(true)}><FolderInput size={19} /> {ticked.size ? `Pindahkan ${ticked.size} entri` : 'Tick entri dulu'}</button> : <>
        <button className="btn gold grow" style={{ minHeight: 56, borderRadius: 28, boxShadow: '0 8px 24px #0006' }} onClick={() => begin('write', bookId)}><PenLine size={19} /> Tulis entri</button>
        <button className="btn" style={{ width: 56, minHeight: 56, borderRadius: 28, padding: 0, boxShadow: '0 8px 24px #0006' }} aria-label="Tambah dari galeri" onClick={() => begin('gallery', bookId)}><Images size={21} /></button></>}
      </div>
      <MoveSheet open={moving} close={() => setMoving(false)} from={bookId} count={ticked.size} done={(to) => { setMoving(false); void moveEntries([...ticked], to).catch(fail); stopPicking(); }} />
    </div>
  );
}
