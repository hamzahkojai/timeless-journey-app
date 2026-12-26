import { ArrowLeft, ImagePlus, Sticker, Undo2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { bringIn } from '../lib/add';
import { COLORS, PATTERNS } from '../lib/art';
import { t } from '../lib/lang';
import { newId } from '../lib/native';
import { pickFromGallery } from '../lib/start';
import { close, dropFiles, fail, saveBook, useApp } from '../lib/store';
import type { Cover as CoverT } from '../lib/types';
import { ask, useLayer } from '../ui/kit';
import { Cover, ShapeBar } from '../ui/pieces';
import { Stage } from '../ui/Stage';
import { StickerPicker } from './StickerPicker';

export function CoverEditor({ bookId }: { bookId: string }) {
  const book = useApp((s) => s.books[bookId]);
  const [c, setC] = useState<CoverT>(book.cover);
  const [chosen, choose] = useState<string>();
  const [picking, setPicking] = useState(false);
  const added = useRef<string[]>([]);
  const leave = async () => {
    if (JSON.stringify(c) !== JSON.stringify(book.cover)) {
      const how = await ask({ title: t('Simpan kulit buku?', 'Save the cover?'), options: [{ id: 'save', label: t('Simpan', 'Save'), strong: true }, { id: 'drop', label: t('Buang perubahan', 'Discard changes') }] });
      if (!how) return;
      if (how === 'save') return void save();
    }
    close();
    void dropFiles(added.current).catch(() => {});
  };
  useLayer(() => void leave());
  const save = () => saveBook({ ...book, cover: c }).then(close).catch(fail);
  const photo = async () => {
    const [m] = await bringIn((await pickFromGallery()).slice(0, 1));
    if (!m?.thumb) return;
    added.current.push(m.file);
    setC((x) => ({ ...x, photo: m.kind === 'video' ? { ...m, view: m.thumb } : m }));
  };
  return (
    <div className="screen">
      <div className="bar">
        <button className="icon" onClick={leave} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button>
        <h2 className="grow cut">{book.name}</h2>
        <button className="btn gold small" onClick={save}>{t('Simpan', 'Save')}</button>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'grid', placeItems: 'center', padding: '10px 0 22px', containerType: 'size' }}>
        <div className="book" style={{ width: 'min(68cqw, 72cqh)', boxShadow: '18px 22px 44px -10px #000a' }}>
          <Cover book={{ name: book.name, cover: c }} bare />
          <div className="cover" style={{ background: 'none', boxShadow: 'none' }}>
            <Stage items={c.items} chosen={chosen} choose={choose} set={(f) => setC((x) => ({ ...x, items: f(x.items) }))} />
            {!c.items.some((i) => i.type === 'text') && <div className="title">{book.name}</div>}
          </div>
        </div>
      </div>
      <div style={{ background: 'var(--deep)', padding: '16px 0 calc(var(--bottom) + 16px)', display: 'grid', gap: 14, borderTop: '1px solid var(--line)' }}>
        <div className="hscroll" style={{ padding: '0 18px' }}>
          <button className="chip on" onClick={() => setPicking(true)}><Sticker size={16} /> {t('Stiker', 'Stickers')}</button>
          <button className="chip" onClick={photo}><ImagePlus size={16} /> {t('Gambar kulit', 'Cover photo')}</button>
          {c.photo && <button className="chip" onClick={() => setC((x) => ({ ...x, photo: undefined }))}><Undo2 size={16} /> {t('Buang gambar', 'Remove photo')}</button>}
        </div>
        <ShapeBar p={c.items.find((x) => x.id === chosen)} set={(shape) => setC((x) => ({ ...x, items: x.items.map((y) => (y.id === chosen ? { ...y, shape } : y)) }))} />
        <div className="hscroll" style={{ padding: '4px 18px' }}>
          {COLORS.map((x) => <button key={x} aria-label={t(`Warna ${x}`, `Colour ${x}`)} onClick={() => setC({ ...c, color: x })} style={{ flex: 'none', width: 40, height: 40, borderRadius: 20, background: x, boxShadow: c.color === x ? '0 0 0 3px var(--deep), 0 0 0 5.5px var(--gold)' : 'inset 0 0 0 1px #fff3' }} />)}
        </div>
        {!c.photo && <div className="hscroll" style={{ padding: '0 18px' }}>
          {Object.entries(PATTERNS).map(([id, p]) => <button key={id} className={'chip' + (c.pattern === id ? ' on' : '')} onClick={() => setC({ ...c, pattern: id })}>{p.name}</button>)}
        </div>}
      </div>
      <StickerPicker open={picking} close={() => setPicking(false)} done={(all) => {
        const fresh = all.map((p, i) => ({ ...p, id: newId(), x: 0.5 + i * 0.05, y: 0.42 + i * 0.05, s: 1.3, r: Math.random() * 16 - 8 }));
        added.current.push(...all.flatMap((p) => (p.media ? [p.media.file] : [])));
        setC((x) => ({ ...x, items: [...x.items, ...fresh] }));
        choose(fresh[fresh.length - 1].id);
        setPicking(false);
      }} />
    </div>
  );
}
