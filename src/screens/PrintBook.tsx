import { ArrowLeft, BookText, Download, Share2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cardFonts } from '../lib/card';
import { bytes, monthKey } from '../lib/dates';
import { monthName } from '../lib/film';
import { amount, t } from '../lib/lang';
import { native } from '../lib/native';
import { makeBook, type Made } from '../lib/print';
import { outside } from '../lib/start';
import { close, fail, live, toast, useApp } from '../lib/store';
import { useLayer } from '../ui/kit';

/** Makes a book to print or keep out of a journal. */
export function PrintBook({ bookId }: { bookId?: string }) {
  const books = useApp((s) => s.books);
  const entries = useApp((s) => s.entries);
  const settings = useApp((s) => s.settings);
  const [from, setFrom] = useState(bookId);
  const all = useMemo(() => live(entries, from).sort((a, b) => a.at - b.at), [entries, from]);
  const months = useMemo(() => [...new Set(all.map((e) => monthKey(e.at)))], [all]);
  const [range, setRange] = useState<{ a?: string; b?: string }>({});
  const [want, setWant] = useState({ photos: true, place: true, songs: true });
  const [fav, setFav] = useState(false);
  const [part, setPart] = useState<number>();
  const [made, setMade] = useState<Made>();
  const stopped = useRef(false);
  // A month that this book doesn't have falls back to its first or last.
  const a = range.a && months.includes(range.a) ? range.a : months[0];
  const b = range.b && months.includes(range.b) ? range.b : months[months.length - 1];
  const chosen = all.filter((e) => monthKey(e.at) >= a && monthKey(e.at) <= b && (!fav || e.fav));
  const working = part != null;
  const list = Object.values(books).sort((x, y) => x.createdAt - y.createdAt);

  useEffect(() => () => { stopped.current = true; }, []);
  const cancel = () => { stopped.current = true; };
  useLayer(cancel, working);
  useLayer(() => setMade(undefined), !!made);

  const make = async () => {
    stopped.current = false;
    setPart(0);
    try {
      await cardFonts();
      const book = from ? books[from] : undefined;
      const done = await makeBook({ name: book?.name ?? 'Timeless Journey', color: book?.cover.color ?? '#1f3a56', photo: book?.cover.photo, cover: book?.cover }, settings.name, chosen, want, setPart, () => stopped.current);
      if (done && !stopped.current) setMade(done);
    } catch (e) {
      if (!stopped.current) fail(e);
    } finally {
      setPart(undefined);
    }
  };
  const send = (to: 'share' | 'files') => outside(() => native.sendBook({ path: made!.path, to })).then((r) => { if (to === 'files' && r?.saved) toast(t('Buku PDF dah disimpan.', 'The PDF book has been saved.')); }, fail);

  if (made) return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={() => setMade(undefined)} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><div className="grow"><h2 className="cut">{t('Buku dah siap', 'Your book is ready')}</h2><span className="small soft">{amount(made.pages, 'muka surat', 'page')}, {bytes(made.size)}</span></div></div>
      <div className="leaves">
        {made.looks.map((l, i) => <img key={i} src={l} alt={t(`Muka surat ${i + 1}`, `Page ${i + 1}`)} />)}
        {made.pages > made.looks.length && <p className="soft">{t(`dan ${made.pages - made.looks.length} muka surat lagi`, `and ${amount(made.pages - made.looks.length, '', 'more page')}`)}</p>}
      </div>
      <div className="row" style={{ gap: 10, padding: '8px 18px calc(var(--bottom) + 16px)', flex: 'none' }}>
        <button className="btn gold grow" style={{ minHeight: 54, borderRadius: 27 }} onClick={() => void send('files')}><Download size={19} /> {t('Simpan PDF', 'Save PDF')}</button>
        <button className="btn" style={{ minHeight: 54, borderRadius: 27 }} onClick={() => void send('share')}><Share2 size={19} /> {t('Kongsi', 'Share')}</button>
      </div>
    </div>
  );
  const pick = (label: string, value: string, options: string[], set: (v: string) => void) => (
    <label className="grow" style={{ minWidth: 0 }}><span className="small soft">{label}</span>
      <select className="field" style={{ width: '100%', marginTop: 6, padding: '13px 8px' }} value={value} onChange={(e) => set(e.target.value)}>{options.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select>
    </label>
  );
  const chip = (on: boolean, text: string, flip: () => void) => <button key={text} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={flip}>{text}</button>;
  return (
    <div className="screen">
      <div className="bar">
        <button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button>
        <div className="grow"><h2 className="cut">{t('Buku PDF', 'PDF book')}</h2><span className="small soft">{amount(chosen.length, 'entri', 'entry', 'entries')}</span></div>
      </div>
      <div className="scroll" style={{ paddingBottom: 16 }}>
        {list.length > 1 && <>
          <h3 style={{ padding: '10px 0' }}>{t('Buku', 'Book')}</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{list.map((x) => chip(from === x.id, x.name, () => setFrom(x.id)))}{chip(!from, t('Semua buku', 'All books'), () => setFrom(undefined))}</div>
        </>}
        {months.length > 1 && <>
          <h3 style={{ padding: '22px 0 10px' }}>{t('Bulan', 'Months')}</h3>
          <div className="row" style={{ gap: 12 }}>
            {pick(t('Dari', 'From'), a, months, (v) => setRange({ a: v, b: b < v ? v : b }))}
            {pick(t('Hingga', 'To'), b, months.filter((m) => m >= a), (v) => setRange({ a, b: v }))}
          </div>
        </>}
        <h3 style={{ padding: '22px 0 10px' }}>{t('Masukkan', 'Include')}</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {chip(want.photos, t('Gambar', 'Photos'), () => setWant({ ...want, photos: !want.photos }))}
          {chip(want.place, t('Tempat', 'Places'), () => setWant({ ...want, place: !want.place }))}
          {chip(want.songs, t('Lagu dan suara', 'Songs and voice notes'), () => setWant({ ...want, songs: !want.songs }))}
          {chip(fav, t('Kegemaran je', 'Favourites only'), () => setFav(!fav))}
        </div>
        <p className="small soft" style={{ paddingTop: 20 }}>{t('Saiz A5, sedia untuk cetak. Video masuk sebagai gambar.', 'A5 size, ready to print. Videos appear as pictures.')}</p>
      </div>
      <div className="lastbar" style={{ flex: 'none', padding: '10px 18px calc(var(--bottom) + 16px)' }}>
        {working ? (
          <div className="card" role="status" style={{ padding: '14px 18px', display: 'grid', gap: 10 }}>
            <div className="row"><strong className="grow">{t('Tengah susun buku…', 'Making the book…')} {Math.round(part * 100)}%</strong><button className="small" style={{ color: 'var(--danger)', padding: 6 }} onClick={cancel}>{t('Batal', 'Cancel')}</button></div>
            <div className="meter" style={{ margin: 0 }}><i style={{ width: `${part * 100}%` }} /></div>
            <span className="small soft">{t('Jangan tutup app dulu.', 'Keep the app open for now.')}</span>
          </div>
        ) : <button className="btn gold wide" style={{ minHeight: 56, borderRadius: 28 }} disabled={!chosen.length} onClick={() => void make()}><BookText size={20} /> {t('Buat buku', 'Make the book')}</button>}
      </div>
    </div>
  );
}
