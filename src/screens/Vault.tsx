import { ArrowLeft, Camera, Globe, ImagePlus, Images, MoreVertical, Pencil, Plus, RefreshCw, Search, Share2, SquarePen, FolderInput, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bringIn } from '../lib/add';
import { cleanLink } from '../lib/convert';
import { longDate } from '../lib/dates';
import { amount, t } from '../lib/lang';
import { native, src } from '../lib/native';
import { hostOf, REST, STARTERS } from '../lib/sort';
import { outside, pickFromGallery, shoot } from '../lib/start';
import { blankEntry, close, fail, open, toast, useApp } from '../lib/store';
import type { Folder, Item, Media } from '../lib/types';
import { openFolder } from '../lib/unfold';
import { useWide } from '../lib/wide';
import { deleteFolder, deleteItem, dress, keepLink, keepNote, keepPhotos, linkIn, look, mend, moveItem, newFolder, saveFolder, saveItem, setPicture, takePicture } from '../lib/vault';
import { ask, Sheet, useLayer } from '../ui/kit';
import { LinkCard } from '../ui/LinkCard';
import { Pic } from '../ui/pieces';
import { Viewer } from '../ui/Viewer';
import { useMore } from './BookView';

const COLORS = ['#ffb067', '#ffc24b', '#a5d977', '#8fd3b6', '#6fc6c4', '#8fb8ea', '#c9b6ff', '#ff9dbb', '#ff9a86', '#c8ccd2'];
const FACES = ['📌', '⭐', '❤️', '🎁', '🚗', '🎮', '💍', '🎓', '⚽', '🐈', '🌸', '☕', '👗', '💄', '🔧', '📷', '🎨', '🎉', '🏍️', '💻', '📱', '🧾', '🌙', '🔥'];

const newest = (a: { createdAt: number }, b: { createdAt: number }) => b.createdAt - a.createdAt;
export const inFolder = (items: Record<string, Item>, id: string) => Object.values(items).filter((i) => i.folderId === id).sort(newest);

/** A coloured folder with what was saved last looking out of it. */
export function FolderCard({ f, items }: { f: Folder; items: Item[] }) {
  const seen = [...items.filter((i) => i.media), ...items.filter((i) => !i.media)].slice(0, 3);
  return (
    <button className="folder" data-folder={f.id} style={{ '--c': f.color } as React.CSSProperties} onClick={(e) => openFolder(f.id, e.currentTarget)} aria-label={`${f.name}, ${amount(items.length, 'simpanan', 'thing')}`}>
      <span className="back" />
      {seen.map((i, k) => <span key={i.id} data-peek={i.id} className={`peek p${k}`}>{i.media ? <img src={src.thumb(i.media) || src.full(i.media)} alt="" loading="lazy" /> : <span>{i.title || i.note || hostOf(i.url)}</span>}</span>)}
      <span className="front"><i>{f.face}</i><b className="cut">{f.name}</b><small>{items.length}</small></span>
    </button>
  );
}

/** One box takes either a link or a note, and photos come from the gallery or the camera. */
function AddSheet({ on, close, folderId }: { on: boolean; close: () => void; folderId?: string }) {
  const [v, setV] = useState('');
  useEffect(() => { if (on) setV(''); }, [on]);
  const found = linkIn(v);
  const link = cleanLink(found ?? v)?.url;
  const save = () => {
    const rest = found ? v.replace(found, ' ').replace(/\s+/g, ' ').trim() : '';
    close();
    (link ? keepLink(link, rest || undefined, folderId) : keepNote(v.trim(), folderId)).catch(fail);
  };
  const photos = async (get: () => Promise<Media[]>) => {
    close();
    const all = await get();
    if (all.length) await keepPhotos(all, folderId);
  };
  return (
    <Sheet open={on} close={close} title={t('Simpan apa?', 'What do you want to save?')}>
      <form style={{ display: 'grid', gap: 12, paddingBottom: 10 }} onSubmit={(e) => { e.preventDefault(); if (v.trim()) save(); }}>
        <textarea className="field" rows={3} autoCapitalize="none" placeholder={t('Tampal link, atau tulis nota', 'Paste a link, or write a note')} aria-label={t('Link atau nota', 'Link or note')} value={v} onChange={(e) => setV(e.target.value)} style={{ resize: 'none' }} />
        <button className="btn gold wide" disabled={!v.trim()}>{link ? t('Simpan link', 'Save link') : t('Simpan nota', 'Save note')}</button>
      </form>
      <button className="option" onClick={() => photos(async () => bringIn(await pickFromGallery())).catch(fail)}><Images size={20} /> {t('Gambar dari galeri', 'Photos from gallery')}</button>
      <button className="option" onClick={() => photos(async () => { const m = await shoot('image'); return m ? [m] : []; }).catch(fail)}><Camera size={20} /> {t('Ambil gambar', 'Take a photo')}</button>
      {!folderId && <p className="small soft" style={{ paddingTop: 10 }}>{t('App pilih folder sendiri. Kalau kau pindahkan, app belajar untuk yang seterusnya.', 'The app picks a folder by itself. If you move something, it learns for next time.')}</p>}
    </Sheet>
  );
}

function FolderSheet({ f, on, close, gone }: { f?: Folder; on: boolean; close: () => void; gone?: () => void }) {
  const [d, setD] = useState({ name: '', face: '⭐', color: COLORS[5], words: '' });
  useEffect(() => { if (on) setD(f ? { ...f, words: f.words.join(', ') } : { name: '', face: '⭐', color: COLORS[5], words: '' }); }, [on]);
  const words = d.words.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
  return (
    <Sheet open={on} close={close} title={f ? 'Edit folder' : t('Folder baru', 'New folder')}>
      <form style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }} onSubmit={(e) => {
        e.preventDefault();
        const name = d.name.trim();
        if (!name) return;
        close();
        (f ? saveFolder({ ...f, name, face: d.face, color: d.color, words }) : newFolder(name, d.face, d.color, words)).catch(fail);
      }}>
        <input className="field" placeholder={t('Nama folder', 'Folder name')} aria-label={t('Nama folder', 'Folder name')} maxLength={30} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        <div className="hscroll faces">{[...new Set([d.face, ...STARTERS.map((s) => s.face), ...FACES])].map((x) => <button type="button" key={x} className={x === d.face ? 'on' : ''} aria-pressed={x === d.face} onClick={() => setD({ ...d, face: x })}>{x}</button>)}</div>
        <div className="hues">{COLORS.map((c, i) => <button type="button" key={c} style={{ background: c }} className={c === d.color ? 'on' : ''} aria-label={t(`Warna ${i + 1}`, `Colour ${i + 1}`)} aria-pressed={c === d.color} onClick={() => setD({ ...d, color: c })} />)}</div>
        <label style={{ display: 'grid', gap: 7 }}><span className="small soft">{t('Perkataan yang masuk folder ni sendiri, asingkan dengan koma', 'Words that go into this folder by themselves, separated by commas')}</span><input className="field" autoCapitalize="none" placeholder={t('kereta, mudah.my, tayar', 'car, mudah.my, tyres')} value={d.words} onChange={(e) => setD({ ...d, words: e.target.value })} /></label>
        <button className="btn gold wide" disabled={!d.name.trim()}>{t('Simpan', 'Save')}</button>
        {f && f.id !== REST && (
          <button type="button" className="btn wide" style={{ color: 'var(--danger)' }} onClick={async () => {
            close();
            if (await ask({ title: t(`Buang folder ${f.name}?`, `Delete the folder ${f.name}?`), text: t('Isinya tak hilang, cuma dipindahkan ke folder lain.', 'What\'s inside isn\'t lost, just moved to other folders.'), options: [{ id: 'y', label: t('Buang folder', 'Delete folder') }] })) {
              gone?.();
              deleteFolder(f.id).catch(fail);
            }
          }}><Trash2 size={18} /> {t('Buang folder', 'Delete folder')}</button>
        )}
      </form>
    </Sheet>
  );
}

function ItemCard({ i, side, menu, onClick }: { i: Item; side?: 'l' | 'r'; menu: () => void; onClick: () => void }) {
  const host = hostOf(i.url);
  if (i.kind === 'link') {
    return (
      <LinkCard item={i.id} url={i.url!} title={i.title} note={i.note} media={i.media} side={side} big={!side} onClick={onClick}>
        <button className="dots3" onClick={menu} aria-label={t('Pilihan', 'Options')}><MoreVertical size={17} /></button>
      </LinkCard>
    );
  }
  return (
    <div className={`keep ${i.kind}`} data-item={i.id}>
      <button className="face" onClick={onClick} aria-label={i.title || i.note || host || t('Gambar', 'Photo')}>
        {i.media && <span className="shot2" style={i.kind === 'photo' && i.media.w && i.media.h ? { aspectRatio: Math.max(0.6, Math.min(1.6, i.media.w / i.media.h)) } : undefined}><Pic m={i.media} /></span>}
        {(i.kind !== 'photo' || i.title || i.note) && (
          <span className="say2">
            {i.title && <b>{i.title}</b>}
            {i.note && <span className={i.kind === 'note' ? 'long' : 'lines soft'}>{i.note}</span>}
            {host && <small className="soft cut">{host}</small>}
          </span>
        )}
      </button>
      <button className="dots3" onClick={menu} aria-label={t('Pilihan', 'Options')}><MoreVertical size={17} /></button>
    </div>
  );
}

/** Saved things in two columns, with everything that can be done to them. */
function Items({ list, empty }: { list: Item[]; empty: string }) {
  const folders = useApp((s) => s.folders);
  const off = useApp((s) => s.settings.foldersOff) ?? [];
  const [menu, setMenu] = useState<Item>();
  const [moving, setMoving] = useState<Item>();
  const [edit, setEdit] = useState<Item>();
  const [zoom, setZoom] = useState<number>();
  const { n, end } = useMore(list.length, 40);
  const photos = list.filter((i) => i.kind === 'photo' && i.media);
  // A link on its own gets the whole width.
  const alone = list.length === 1 && list[0].kind === 'link';
  const wide = useWide();
  const beside = alone ? 1 : wide ? 3 : 2;
  const bare = list.filter((i) => i.kind === 'link' && !i.media).map((i) => i.id).join();
  useEffect(() => { if (bare) void dress(list); }, [bare]);
  const cols = useMemo(() => {
    const c: Item[][] = Array.from({ length: beside }, () => []);
    const h = c.map(() => 0);
    for (const i of list.slice(0, n)) {
      const k = h.indexOf(Math.min(...h));
      c[k].push(i);
      h[k] += i.kind === 'photo' ? 1 / Math.max(0.6, Math.min(1.6, (i.media?.w ?? 1) / (i.media?.h ?? 1))) : i.kind === 'link' ? 1.45 : 0.5 + Math.min(1, (i.note?.length ?? 0) / 160);
    }
    return c;
  }, [list, n, beside]);
  const tap = (i: Item) => {
    if (i.kind === 'link') native.openLink({ url: i.url! }).catch(fail);
    else if (i.kind === 'photo') setZoom(photos.indexOf(i));
    else setEdit(i);
  };
  const picture = async (i: Item) => {
    const all = await bringIn(await pickFromGallery());
    if (all.length) await setPicture(i.id, all);
  };
  const again = async (i: Item) => {
    await look(i.id, false).catch(() => {});
    if (!useApp.getState().items[i.id]?.media) toast(t('Laman ni tak bagi gambar sendiri.', 'This page gives no picture by itself.'), { label: t('Ambil gambar', 'Take a picture'), run: () => void takePicture(i.id).catch(fail) });
  };
  const write = (i: Item) => {
    const e = blankEntry(undefined, i.kind === 'photo' ? (i.media!.at ?? Date.now()) : Date.now());
    if (i.kind === 'link') e.links = [{ url: i.url!, title: i.title, media: i.media }];
    if (i.kind === 'photo') e.media = [i.media!];
    e.title = i.kind === 'link' ? i.title : undefined;
    e.text = i.note ?? '';
    open({ name: 'editor', entry: e, isNew: true });
  };
  const targets = [...Object.values(folders).sort((a, b) => a.name.localeCompare(b.name)), ...STARTERS.filter((s) => !folders[s.id] && !off.includes(s.id))];
  return (
    <>
      {!list.length && <div className="empty"><p>{empty}</p></div>}
      <div className={`masonry ${alone ? 'alone' : ''}`}>{cols.map((c, k) => <div key={k}>{c.map((i) => <ItemCard key={i.id} i={i} side={alone ? undefined : k * 2 < beside - 1 ? 'l' : 'r'} menu={() => setMenu(i)} onClick={() => tap(i)} />)}</div>)}</div>
      <div ref={end} />
      <Sheet open={!!menu} close={() => setMenu(undefined)} title={menu?.title || (menu?.kind === 'photo' ? t('Gambar ni', 'This photo') : menu?.kind === 'note' ? t('Nota ni', 'This note') : t('Link ni', 'This link'))}>
        {menu && (
          <>
            <p className="small soft" style={{ paddingBottom: 6 }}>{t(`Disimpan ${longDate(menu.createdAt)} dalam`, `Saved ${longDate(menu.createdAt)} in`)} {folders[menu.folderId]?.name}</p>
            <button className="option" onClick={() => { setMoving(menu); setMenu(undefined); }}><FolderInput size={20} /> {t('Pindah folder', 'Move to another folder')}</button>
            <button className="option" onClick={() => { setEdit(menu); setMenu(undefined); }}><Pencil size={20} /> {t('Edit tajuk dan nota', 'Edit title and note')}</button>
            {menu.kind === 'link' && <button className="option" onClick={() => { setMenu(undefined); picture(menu).catch(fail); }}><ImagePlus size={20} /> {menu.media ? t('Tukar gambar', 'Change the picture') : t('Letak gambar sendiri', 'Add your own picture')}</button>}
            {menu.kind === 'link' && <button className="option" onClick={() => { setMenu(undefined); takePicture(menu.id).catch(fail); }}><Globe size={20} /> {t('Ambil gambar dari laman', 'Take a picture from the page')}</button>}
            {menu.kind === 'link' && !menu.media && <button className="option" onClick={() => { setMenu(undefined); again(menu).catch(fail); }}><RefreshCw size={20} /> {t('Cari gambar lagi', 'Look for the picture again')}</button>}
            <button className="option" onClick={() => { setMenu(undefined); write(menu); }}><SquarePen size={20} /> {t('Tulis jurnal pasal ni', 'Write about this')}</button>
            <button className="option" onClick={() => { setMenu(undefined); void outside(() => native.share({ files: menu.kind === 'photo' ? [menu.media!.file] : [], text: [menu.title, menu.note, menu.url].filter(Boolean).join('\n') })); }}><Share2 size={20} /> {t('Kongsi', 'Share')}</button>
            <button className="option" style={{ color: 'var(--danger)' }} onClick={async () => { setMenu(undefined); if (await ask({ title: t('Buang simpanan ni?', 'Delete this?'), options: [{ id: 'y', label: t('Buang', 'Delete') }] })) deleteItem(menu.id).catch(fail); }}><Trash2 size={20} /> {t('Buang', 'Delete')}</button>
          </>
        )}
      </Sheet>
      <Sheet open={!!moving} close={() => setMoving(undefined)} title={t('Pindah ke mana?', 'Move where?')}>
        <div className="places">
          {moving && targets.map((f) => <button key={f.id} className={f.id === moving.folderId ? 'on' : ''} style={{ '--c': f.color } as React.CSSProperties} onClick={() => { const i = moving; setMoving(undefined); if (f.id !== i.folderId) moveItem(i, f.id).catch(fail); }}><i>{f.face}</i><span className="cut">{f.name}</span></button>)}
        </div>
      </Sheet>
      <EditSheet i={edit} close={() => setEdit(undefined)} />
      <AnimatePresence>{zoom != null && <Viewer all={photos.map((i) => i.media!)} first={zoom} play={(m) => void outside(() => native.playVideo({ file: m.file }))} close={() => setZoom(undefined)} />}</AnimatePresence>
    </>
  );
}

function EditSheet({ i, close }: { i?: Item; close: () => void }) {
  const [title, setTitle] = useState('');
  const [n, setN] = useState('');
  useEffect(() => { if (i) { setTitle(i.title ?? ''); setN(i.note ?? ''); } }, [i]);
  return (
    <Sheet open={!!i} close={close} title={i?.kind === 'note' ? t('Nota', 'Note') : 'Edit'}>
      <form style={{ display: 'grid', gap: 12 }} onSubmit={(e) => { e.preventDefault(); close(); saveItem({ ...i!, title: title.trim() || undefined, note: n.trim() || undefined }).catch(fail); }}>
        <input className="field" placeholder={t('Tajuk', 'Title')} aria-label={t('Tajuk', 'Title')} value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="field" rows={i?.kind === 'note' ? 9 : 4} placeholder={t('Nota', 'Note')} aria-label={t('Nota', 'Note')} value={n} onChange={(e) => setN(e.target.value)} style={{ resize: 'none' }} />
        <button className="btn gold wide" disabled={i?.kind === 'note' && !n.trim() && !title.trim()}>{t('Simpan', 'Save')}</button>
      </form>
    </Sheet>
  );
}

const Fab = ({ onClick }: { onClick: () => void }) => <motion.button className="btn gold fab" whileTap={{ scale: 0.94 }} onClick={onClick}><Plus size={20} /> {t('Simpan', 'Save')}</motion.button>;

/** All folders, and a search over everything in them. */
export function Vault({ add }: { add?: boolean }) {
  const folders = useApp((s) => s.folders);
  const items = useApp((s) => s.items);
  const [adding, setAdding] = useState(!!add);
  const [making, setMaking] = useState(false);
  const [q, setQ] = useState('');
  useLayer(() => setQ(''), !!q);
  useEffect(() => void mend().catch(fail), []);
  const all = useMemo(() => Object.values(items).sort(newest), [items]);
  const sets = useMemo(() => Object.values(folders).map((f) => ({ f, items: inFolder(items, f.id) })).filter((x) => x.items.length || !STARTERS.some((d) => d.id === x.f.id)).sort((a, b) => (b.items[0]?.createdAt ?? b.f.createdAt) - (a.items[0]?.createdAt ?? a.f.createdAt)), [folders, items]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = useMemo(() => all.filter((i) => { const t = `${i.title ?? ''} ${i.note ?? ''} ${i.url ?? ''} ${folders[i.folderId]?.name ?? ''}`.toLowerCase(); return words.every((w) => t.includes(w)); }), [all, q]);
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><div className="grow"><h2>{t('Simpanan', 'Saved')}</h2><span className="small soft">{amount(all.length, 'benda', 'thing')}</span></div></div>
      <div className="scroll" style={{ paddingBottom: 'calc(var(--bottom) + 104px)' }}>
        {all.length > 0 && <label className="field row" style={{ marginBottom: 18 }}><Search size={19} /><input placeholder={t('Cari dalam simpanan', 'Search saved things')} aria-label={t('Cari dalam simpanan', 'Search saved things')} value={q} onChange={(e) => setQ(e.target.value)} />{q && <button aria-label={t('Kosongkan', 'Clear')} onClick={() => setQ('')}><X size={18} /></button>}</label>}
        {words.length ? <Items list={found} empty={t('Tak jumpa apa-apa.', 'Nothing found.')} /> : (
          <>
            {!all.length && <div className="empty" style={{ paddingTop: 20 }}><h2>{t('Simpan apa-apa je', 'Save anything')}</h2><p>{t('Link resipi, tempat nak pergi, gambar, nota. App susun ikut folder sendiri. Dari app lain pun boleh: tekan Kongsi, pilih Timeless Journey.', 'Recipe links, places to go, photos, notes. The app sorts them into folders. It works from other apps too: tap Share, then choose Timeless Journey.')}</p></div>}
            <div className="folders">
              {sets.map(({ f, items }) => <FolderCard key={f.id} f={f} items={items} />)}
              <button className="folder none" onClick={() => setMaking(true)}><Plus size={26} /><span>{t('Folder baru', 'New folder')}</span></button>
            </div>
          </>
        )}
      </div>
      <Fab onClick={() => setAdding(true)} />
      <AddSheet on={adding} close={() => setAdding(false)} />
      <FolderSheet on={making} close={() => setMaking(false)} />
    </div>
  );
}

export function FolderView({ id }: { id: string }) {
  const f = useApp((s) => s.folders[id]);
  const items = useApp((s) => s.items);
  const list = useMemo(() => inFolder(items, id), [items, id]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  // Kept while the screen slides away after its folder was deleted.
  const last = useRef(f);
  if (f) last.current = f;
  const now = last.current;
  if (!now) return null;
  return (
    <div className="screen" data-page={id}>
      <div className="bar">
        <button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button>
        <i className="badge" style={{ background: now.color }}>{now.face}</i>
        <div className="grow"><h2 className="cut">{now.name}</h2><span className="small soft">{amount(list.length, 'simpanan', 'thing')}</span></div>
        <button className="icon" onClick={() => setEditing(true)} aria-label="Edit folder"><Pencil size={20} /></button>
      </div>
      <div className="scroll" style={{ paddingBottom: 'calc(var(--bottom) + 104px)' }}><Items list={list} empty={t('Folder ni masih kosong.', 'This folder is still empty.')} /></div>
      <Fab onClick={() => setAdding(true)} />
      <AddSheet on={adding} close={() => setAdding(false)} folderId={id} />
      <FolderSheet f={now} on={editing} close={() => setEditing(false)} gone={close} />
    </div>
  );
}
