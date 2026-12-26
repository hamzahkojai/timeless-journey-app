import { ArrowLeft, Camera, Images, MoreVertical, Pencil, Plus, Search, Share2, SquarePen, FolderInput, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bringIn } from '../lib/add';
import { cleanLink } from '../lib/convert';
import { longDate } from '../lib/dates';
import { native, src } from '../lib/native';
import { hostOf, REST, STARTERS } from '../lib/sort';
import { outside, pickFromGallery, shoot } from '../lib/start';
import { blankEntry, close, fail, open, useApp } from '../lib/store';
import type { Folder, Item, Media } from '../lib/types';
import { deleteFolder, deleteItem, keepLink, keepNote, keepPhotos, linkIn, mend, moveItem, newFolder, saveFolder, saveItem } from '../lib/vault';
import { ask, Sheet, useLayer } from '../ui/kit';
import { Pic } from '../ui/pieces';
import { Viewer } from '../ui/Viewer';
import { useMore } from './BookView';

const COLORS = ['#ffb067', '#ffc24b', '#a5d977', '#8fd3b6', '#6fc6c4', '#8fb8ea', '#c9b6ff', '#ff9dbb', '#ff9a86', '#c8ccd2'];
const FACES = ['📌', '⭐', '❤️', '🎁', '🚗', '🎮', '💍', '🎓', '⚽', '🐈', '🌸', '☕', '👗', '💄', '🔧', '📷', '🎨', '🎉', '🏍️', '💻', '📱', '🧾', '🌙', '🔥'];

const newest = (a: { createdAt: number }, b: { createdAt: number }) => b.createdAt - a.createdAt;
export const inFolder = (items: Record<string, Item>, id: string) => Object.values(items).filter((i) => i.folderId === id).sort(newest);

/** A coloured folder with what was saved last looking out of it. */
export function FolderCard({ f, items, onClick }: { f: Folder; items: Item[]; onClick: () => void }) {
  const seen = [...items.filter((i) => i.media), ...items.filter((i) => !i.media)].slice(0, 3);
  return (
    <button className="folder" style={{ '--c': f.color } as React.CSSProperties} onClick={onClick} aria-label={`${f.name}, ${items.length} simpanan`}>
      <span className="back" />
      {seen.map((i, k) => <span key={i.id} className={`peek p${k}`}>{i.media ? <img src={src.thumb(i.media) || src.full(i.media)} alt="" loading="lazy" /> : <span>{i.title || i.note || hostOf(i.url)}</span>}</span>)}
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
    <Sheet open={on} close={close} title="Simpan apa?">
      <form style={{ display: 'grid', gap: 12, paddingBottom: 10 }} onSubmit={(e) => { e.preventDefault(); if (v.trim()) save(); }}>
        <textarea className="field" rows={3} autoCapitalize="none" placeholder="Tampal link, atau tulis nota" aria-label="Link atau nota" value={v} onChange={(e) => setV(e.target.value)} style={{ resize: 'none' }} />
        <button className="btn gold wide" disabled={!v.trim()}>{link ? 'Simpan link' : 'Simpan nota'}</button>
      </form>
      <button className="option" onClick={() => photos(async () => bringIn(await pickFromGallery())).catch(fail)}><Images size={20} /> Gambar dari galeri</button>
      <button className="option" onClick={() => photos(async () => { const m = await shoot('image'); return m ? [m] : []; }).catch(fail)}><Camera size={20} /> Ambil gambar</button>
      {!folderId && <p className="small soft" style={{ paddingTop: 10 }}>App pilih folder sendiri. Kalau kau pindahkan, app belajar untuk yang seterusnya.</p>}
    </Sheet>
  );
}

function FolderSheet({ f, on, close, gone }: { f?: Folder; on: boolean; close: () => void; gone?: () => void }) {
  const [d, setD] = useState({ name: '', face: '⭐', color: COLORS[5], words: '' });
  useEffect(() => { if (on) setD(f ? { ...f, words: f.words.join(', ') } : { name: '', face: '⭐', color: COLORS[5], words: '' }); }, [on]);
  const words = d.words.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
  return (
    <Sheet open={on} close={close} title={f ? 'Edit folder' : 'Folder baru'}>
      <form style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }} onSubmit={(e) => {
        e.preventDefault();
        const name = d.name.trim();
        if (!name) return;
        close();
        (f ? saveFolder({ ...f, name, face: d.face, color: d.color, words }) : newFolder(name, d.face, d.color, words)).catch(fail);
      }}>
        <input className="field" placeholder="Nama folder" aria-label="Nama folder" maxLength={30} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        <div className="hscroll faces">{[...new Set([d.face, ...STARTERS.map((s) => s.face), ...FACES])].map((x) => <button type="button" key={x} className={x === d.face ? 'on' : ''} aria-pressed={x === d.face} onClick={() => setD({ ...d, face: x })}>{x}</button>)}</div>
        <div className="hues">{COLORS.map((c, i) => <button type="button" key={c} style={{ background: c }} className={c === d.color ? 'on' : ''} aria-label={`Warna ${i + 1}`} aria-pressed={c === d.color} onClick={() => setD({ ...d, color: c })} />)}</div>
        <label style={{ display: 'grid', gap: 7 }}><span className="small soft">Perkataan yang masuk folder ni sendiri, asingkan dengan koma</span><input className="field" autoCapitalize="none" placeholder="kereta, mudah.my, tayar" value={d.words} onChange={(e) => setD({ ...d, words: e.target.value })} /></label>
        <button className="btn gold wide" disabled={!d.name.trim()}>Simpan</button>
        {f && f.id !== REST && (
          <button type="button" className="btn wide" style={{ color: 'var(--danger)' }} onClick={async () => {
            close();
            if (await ask({ title: `Buang folder ${f.name}?`, text: 'Isinya tak hilang, cuma dipindahkan ke folder lain.', options: [{ id: 'y', label: 'Buang folder' }] })) {
              gone?.();
              deleteFolder(f.id).catch(fail);
            }
          }}><Trash2 size={18} /> Buang folder</button>
        )}
      </form>
    </Sheet>
  );
}

function ItemCard({ i, menu, onClick }: { i: Item; menu: () => void; onClick: () => void }) {
  const host = hostOf(i.url);
  return (
    <div className={`keep ${i.kind}`}>
      <button className="face" onClick={onClick} aria-label={i.title || i.note || host || 'Gambar'}>
        {i.media ? <span className="shot2" style={i.kind === 'photo' && i.media.w && i.media.h ? { aspectRatio: Math.max(0.6, Math.min(1.6, i.media.w / i.media.h)) } : undefined}><Pic m={i.media} /></span>
          : i.kind === 'link' && <span className="mono">{host.charAt(0).toUpperCase()}</span>}
        {(i.kind !== 'photo' || i.title || i.note) && (
          <span className="say2">
            {i.title && <b>{i.title}</b>}
            {i.note && <span className={i.kind === 'note' ? 'long' : 'lines soft'}>{i.note}</span>}
            {host && <small className="soft cut">{host}</small>}
          </span>
        )}
      </button>
      <button className="dots3" onClick={menu} aria-label="Pilihan"><MoreVertical size={17} /></button>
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
  const cols = useMemo(() => {
    const c: Item[][] = [[], []];
    const h = [0, 0];
    for (const i of list.slice(0, n)) {
      const k = h[0] <= h[1] ? 0 : 1;
      c[k].push(i);
      h[k] += i.kind === 'photo' ? 1 / Math.max(0.6, Math.min(1.6, (i.media?.w ?? 1) / (i.media?.h ?? 1))) : i.kind === 'link' ? 1.15 : 0.5 + Math.min(1, (i.note?.length ?? 0) / 160);
    }
    return c;
  }, [list, n]);
  const tap = (i: Item) => {
    if (i.kind === 'link') native.openLink({ url: i.url! }).catch(fail);
    else if (i.kind === 'photo') setZoom(photos.indexOf(i));
    else setEdit(i);
  };
  const write = (i: Item) => {
    const e = blankEntry(undefined, i.kind === 'photo' ? (i.media!.at ?? Date.now()) : Date.now());
    if (i.kind === 'link') e.links = [{ url: i.url!, title: i.title }];
    if (i.kind === 'photo') e.media = [i.media!];
    e.title = i.kind === 'link' ? i.title : undefined;
    e.text = i.note ?? '';
    open({ name: 'editor', entry: e, isNew: true });
  };
  const targets = [...Object.values(folders).sort((a, b) => a.name.localeCompare(b.name)), ...STARTERS.filter((s) => !folders[s.id] && !off.includes(s.id))];
  return (
    <>
      {!list.length && <div className="empty"><p>{empty}</p></div>}
      <div className="masonry">{cols.map((c, k) => <div key={k}>{c.map((i) => <ItemCard key={i.id} i={i} menu={() => setMenu(i)} onClick={() => tap(i)} />)}</div>)}</div>
      <div ref={end} />
      <Sheet open={!!menu} close={() => setMenu(undefined)} title={menu?.title || (menu?.kind === 'photo' ? 'Gambar ni' : menu?.kind === 'note' ? 'Nota ni' : 'Link ni')}>
        {menu && (
          <>
            <p className="small soft" style={{ paddingBottom: 6 }}>Disimpan {longDate(menu.createdAt)} dalam {folders[menu.folderId]?.name}</p>
            <button className="option" onClick={() => { setMoving(menu); setMenu(undefined); }}><FolderInput size={20} /> Pindah folder</button>
            <button className="option" onClick={() => { setEdit(menu); setMenu(undefined); }}><Pencil size={20} /> Edit tajuk dan nota</button>
            <button className="option" onClick={() => { setMenu(undefined); write(menu); }}><SquarePen size={20} /> Tulis jurnal pasal ni</button>
            <button className="option" onClick={() => { setMenu(undefined); void outside(() => native.share({ files: menu.kind === 'photo' ? [menu.media!.file] : [], text: [menu.title, menu.note, menu.url].filter(Boolean).join('\n') })); }}><Share2 size={20} /> Kongsi</button>
            <button className="option" style={{ color: 'var(--danger)' }} onClick={async () => { setMenu(undefined); if (await ask({ title: 'Buang simpanan ni?', options: [{ id: 'y', label: 'Buang' }] })) deleteItem(menu.id).catch(fail); }}><Trash2 size={20} /> Buang</button>
          </>
        )}
      </Sheet>
      <Sheet open={!!moving} close={() => setMoving(undefined)} title="Pindah ke mana?">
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
  const [t, setT] = useState('');
  const [n, setN] = useState('');
  useEffect(() => { if (i) { setT(i.title ?? ''); setN(i.note ?? ''); } }, [i]);
  return (
    <Sheet open={!!i} close={close} title={i?.kind === 'note' ? 'Nota' : 'Edit'}>
      <form style={{ display: 'grid', gap: 12 }} onSubmit={(e) => { e.preventDefault(); close(); saveItem({ ...i!, title: t.trim() || undefined, note: n.trim() || undefined }).catch(fail); }}>
        <input className="field" placeholder="Tajuk" aria-label="Tajuk" value={t} onChange={(e) => setT(e.target.value)} />
        <textarea className="field" rows={i?.kind === 'note' ? 9 : 4} placeholder="Nota" aria-label="Nota" value={n} onChange={(e) => setN(e.target.value)} style={{ resize: 'none' }} />
        <button className="btn gold wide" disabled={i?.kind === 'note' && !n.trim() && !t.trim()}>Simpan</button>
      </form>
    </Sheet>
  );
}

const Fab = ({ onClick }: { onClick: () => void }) => <motion.button className="btn gold fab" whileTap={{ scale: 0.94 }} onClick={onClick}><Plus size={20} /> Simpan</motion.button>;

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
      <div className="bar"><button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button><div className="grow"><h2>Simpanan</h2><span className="small soft">{all.length} benda</span></div></div>
      <div className="scroll" style={{ paddingBottom: 'calc(var(--bottom) + 104px)' }}>
        {all.length > 0 && <label className="field row" style={{ marginBottom: 18 }}><Search size={19} /><input placeholder="Cari dalam simpanan" aria-label="Cari dalam simpanan" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button aria-label="Kosongkan" onClick={() => setQ('')}><X size={18} /></button>}</label>}
        {words.length ? <Items list={found} empty="Tak jumpa apa-apa." /> : (
          <>
            {!all.length && <div className="empty" style={{ paddingTop: 20 }}><h2>Simpan apa-apa je</h2><p>Link resipi, tempat nak pergi, gambar, nota. App susun ikut folder sendiri. Dari app lain pun boleh: tekan Kongsi, pilih Timeless Journey.</p></div>}
            <div className="folders">
              {sets.map(({ f, items }) => <FolderCard key={f.id} f={f} items={items} onClick={() => open({ name: 'folder', id: f.id })} />)}
              <button className="folder none" onClick={() => setMaking(true)}><Plus size={26} /><span>Folder baru</span></button>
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
    <div className="screen">
      <div className="bar">
        <button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button>
        <i className="badge" style={{ background: now.color }}>{now.face}</i>
        <div className="grow"><h2 className="cut">{now.name}</h2><span className="small soft">{list.length} simpanan</span></div>
        <button className="icon" onClick={() => setEditing(true)} aria-label="Edit folder"><Pencil size={20} /></button>
      </div>
      <div className="scroll" style={{ paddingBottom: 'calc(var(--bottom) + 104px)' }}><Items list={list} empty="Folder ni masih kosong." /></div>
      <Fab onClick={() => setAdding(true)} />
      <AddSheet on={adding} close={() => setAdding(false)} folderId={id} />
      <FolderSheet f={now} on={editing} close={() => setEditing(false)} gone={close} />
    </div>
  );
}
