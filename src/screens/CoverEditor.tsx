import { ArrowLeft, ImagePlus, Sticker, Undo2 } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { bringIn } from '../lib/add';
import { COLORS, PATTERNS } from '../lib/art';
import { t } from '../lib/lang';
import { newId } from '../lib/native';
import { SKINS, skinOf } from '../lib/skins';
import { pickFromGallery } from '../lib/start';
import { close, dropFiles, fail, saveBook, useApp } from '../lib/store';
import type { Cover as CoverT } from '../lib/types';
import { ask, useLayer } from '../ui/kit';
import { Cover, ShapeBar } from '../ui/pieces';
import { Stage } from '../ui/Stage';
import { StickerPicker } from './StickerPicker';

const Swatch = memo(({ name, id, on, pick }: { name: string; id: string; on: boolean; pick: (id: string) => void }) => (
  <button className={on ? 'on' : ''} aria-pressed={on} onClick={() => pick(id)}>
    <span className="book"><Cover book={{ name, cover: { color: SKINS[id].color, pattern: 'plain', style: id, items: [] } }} /></span>
    {SKINS[id].name}
  </button>
));

/** All ready-made covers with the book's own name on them. `plain` is the cover without a style. */
function Styles({ name, plain, now, pick }: { name: string; plain: CoverT; now?: string; pick: (id?: string) => void }) {
  const ids = Object.keys(SKINS), at = now ? ids.indexOf(now) : -1;
  // A few at a time, so the screen can open while they are drawn.
  const [shown, show] = useState(0);
  useEffect(() => {
    if (shown >= ids.length) return;
    const wait = setTimeout(() => show(shown + 1), shown ? 30 : 260);
    return () => clearTimeout(wait);
  }, [shown]);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { if (at > 2) row.current!.scrollLeft = (at - 1) * 78; }, []);
  return (
    <div className="hscroll skins" ref={row} style={{ padding: '6px 18px', gap: 12 }}>
      <button className={now ? '' : 'on'} aria-pressed={!now} onClick={() => pick()}><span className="book"><Cover book={{ name, cover: { ...plain, items: [] } }} /></span>{t('Asal', 'Original')}</button>
      {ids.map((id, i) => i < shown || id === now ? <Swatch key={id} id={id} name={name} on={now === id} pick={pick} /> : <button key={id}><span className="book" style={{ background: SKINS[id].color }} />{SKINS[id].name}</button>)}
    </div>
  );
}

export function CoverEditor({ bookId }: { bookId: string }) {
  const book = useApp((s) => s.books[bookId]);
  const [c, setC] = useState<CoverT>(book.cover);
  const [chosen, choose] = useState<string>();
  const [picking, setPicking] = useState(false);
  const added = useRef<string[]>([]);
  const skin = skinOf(c.style);
  // What the cover was without a style, to go back to.
  const plain = useRef({ color: skin ? COLORS[0] : book.cover.color, pattern: book.cover.pattern });
  const dress = useRef((id?: string) => setC((x) => {
    if (!x.style) plain.current = { color: x.color, pattern: x.pattern };
    return id ? { ...x, style: id, color: SKINS[id].color } : { ...x, ...plain.current, style: undefined };
  })).current;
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
  const save = () => saveBook({ ...book, cover: c }).then(() => { close(); void dropFiles(added.current).catch(() => {}); }).catch(fail);
  const photo = async () => {
    const [m] = await bringIn((await pickFromGallery()).slice(0, 1));
    if (!m?.thumb) return;
    added.current.push(m.file);
    setC((x) => ({ ...x, photo: m.kind === 'video' ? { ...m, view: m.thumb } : m }));
  };
  return (
    <div className="screen covering">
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
            {!skin && !c.items.some((i) => i.type === 'text') && <div className="title">{book.name}</div>}
          </div>
        </div>
      </div>
      <div style={{ background: 'var(--deep)', padding: '16px 0 calc(var(--bottom) + 16px)', display: 'grid', gap: 14, borderTop: '1px solid var(--line)' }}>
        <Styles name={book.name} plain={{ ...plain.current, photo: c.photo, items: [] }} now={skin && c.style} pick={dress} />
        <div className="hscroll" style={{ padding: '0 18px' }}>
          <button className="chip on" onClick={() => setPicking(true)}><Sticker size={16} /> {t('Stiker', 'Stickers')}</button>
          <button className="chip" onClick={photo}><ImagePlus size={16} /> {t('Gambar kulit', 'Cover photo')}</button>
          {c.photo && <button className="chip" onClick={() => setC((x) => ({ ...x, photo: undefined }))}><Undo2 size={16} /> {t('Buang gambar', 'Remove photo')}</button>}
        </div>
        <ShapeBar p={c.items.find((x) => x.id === chosen)} set={(shape) => setC((x) => ({ ...x, items: x.items.map((y) => (y.id === chosen ? { ...y, shape } : y)) }))} />
        <div className="hscroll" style={{ padding: '4px 18px' }}>
          {[...new Set([...(skin ? [skin.color] : []), ...COLORS])].map((x) => <button key={x} aria-label={t(`Warna ${x}`, `Colour ${x}`)} onClick={() => setC({ ...c, color: x })} style={{ flex: 'none', width: 40, height: 40, borderRadius: 20, background: x, boxShadow: c.color === x ? '0 0 0 3px var(--deep), 0 0 0 5.5px var(--gold)' : 'inset 0 0 0 1px #fff3' }} />)}
        </div>
        {!c.photo && !skin && <div className="hscroll" style={{ padding: '0 18px' }}>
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
