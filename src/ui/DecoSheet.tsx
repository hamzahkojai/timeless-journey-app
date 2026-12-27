import { Check, ImagePlus, X } from 'lucide-react';
import { useState } from 'react';
import { MINE, muchOf, THEMES, themesOf } from '../lib/deco';
import { t } from '../lib/lang';
import { src } from '../lib/native';
import { addStickers, dropSticker } from '../lib/mine';
import { packUrl } from '../lib/stickers';
import { fail, saveBook, useApp } from '../lib/store';
import type { Book, Deco } from '../lib/types';
import { Sheet } from './kit';

const MUCH = [t('Tiada', 'None'), t('Sikit', 'A few'), t('Sedang', 'Some'), t('Banyak', 'Lots')];

/** Chooses which stickers the book puts on its pages by itself. */
export function DecoSheet({ open, close, book }: { open: boolean; close: () => void; book: Book }) {
  const mine = useApp((s) => s.settings.myStickers);
  const [busy, setBusy] = useState(false);
  const on = themesOf(book.deco), much = muchOf(book.deco);
  // The book may have changed while pictures were being picked.
  const set = (d: (now: Deco | undefined) => Deco) => { const b = useApp.getState().books[book.id]; if (b) saveBook({ ...b, deco: { ...b.deco, ...d(b.deco) } }).catch(fail); };
  const flip = (id: string) => set((d) => { const now = themesOf(d), next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id]; return { themes: next.length ? next : now }; });
  const add = async () => {
    setBusy(true);
    try {
      const got = await addStickers();
      if (got.length) set((d) => ({ themes: [...new Set([...themesOf(d), MINE])] }));
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const tile = (id: string, name: string, pics: string[]) => (
    <button key={id} className={'decotile' + (on.includes(id) ? ' on' : '')} aria-pressed={on.includes(id)} onClick={() => flip(id)}>
      <span className="trio">{pics.slice(0, 3).map((x) => <img key={x} src={x} alt="" loading="lazy" decoding="async" />)}</span>
      <b>{name}</b>
      {on.includes(id) && <i><Check size={14} /></i>}
    </button>
  );
  return (
    <Sheet open={open} close={close} title={t('Stiker dalam buku', 'Stickers in this book')}>
      <div className="seg" role="group" aria-label={t('Banyak mana stiker', 'How many stickers')}>
        {MUCH.map((n, i) => <button key={n} className={much === i ? 'on' : ''} aria-pressed={much === i} onClick={() => set(() => ({ much: i }))}>{n}</button>)}
      </div>
      {much > 0 && <>
        <p className="small soft" style={{ padding: '14px 0 12px' }}>{t('Pilih satu atau campur beberapa. App susun sendiri dalam ruang kosong.', 'Pick one or mix a few. The app arranges them in the empty spaces.')}</p>
        <div className="decotiles">
          {mine.length > 0 && tile(MINE, t('Gambar aku', 'My pictures'), mine.map((m) => src.thumb(m)))}
          {THEMES.map((x) => tile(x.id, x.name, x.refs.filter((_, i) => i % 4 === 1).map(packUrl)))}
        </div>
        <h3 style={{ padding: '22px 0 6px' }}>{t('Gambar kau sendiri', 'Your own pictures')}</h3>
        <p className="small soft" style={{ paddingBottom: 12 }}>{t('Jumpa stiker cantik kat Pinterest? Simpan gambar tu ke galeri, lepas tu tambah kat sini. Latar putih atau kosong akan dipotong sendiri.', 'Found a nice sticker on Pinterest? Save it to your gallery, then add it here. A plain or white background is cut away for you.')}</p>
        <button className="btn gold wide" disabled={busy} onClick={() => void add()}><ImagePlus size={19} /> {t('Tambah gambar', 'Add pictures')}</button>
        {mine.length > 0 && (
          <div className="stickers" style={{ '--cols': 4, paddingTop: 16 } as React.CSSProperties}>
            {mine.map((m) => (
              <div key={m.id} style={{ position: 'relative' }}>
                <img src={src.thumb(m)} alt="" loading="lazy" style={{ aspectRatio: '1', objectFit: 'cover', borderRadius: 14 }} />
                <button className="zap" aria-label={t('Buang dari koleksi', 'Remove from collection')} onClick={() => dropSticker(m).catch(fail)}><X size={14} /></button>
              </div>
            ))}
          </div>
        )}
      </>}
    </Sheet>
  );
}
