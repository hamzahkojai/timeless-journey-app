import { ArrowLeft, ChevronLeft, ChevronRight, Download, FolderInput, GalleryVerticalEnd, Heart, Link2, MapPin, MoreVertical, Pencil, Share2, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { clock, longDate, MONTHS, weekday } from '../lib/dates';
import { native } from '../lib/native';
import { MOODS } from '../lib/prompts';
import { outside } from '../lib/start';
import { close, fail, moveEntries, open, saveEntry, saveSettings, titleOf, toast, trashEntry, useApp, visuals, whileBusy } from '../lib/store';
import type { Media } from '../lib/types';
import { Sheet, useShade } from '../ui/kit';
import { Hero, Pic, VoiceCard } from '../ui/pieces';
import { SongCard } from '../ui/Song';
import { Viewer } from '../ui/Viewer';
import { MoveSheet } from './MoveSheet';

/** Turns like a page: the old one swings away on its spine and the new one waits underneath. */
const leaf = {
  from: (way: number) => ({ rotateY: way < 0 ? -95 : 0, opacity: way < 0 ? 1 : 0.6, zIndex: way < 0 ? 2 : 0 }),
  here: { rotateY: 0, opacity: 1, zIndex: 1 },
  to: (way: number) => ({ rotateY: way > 0 ? -95 : 0, opacity: way > 0 ? 1 : 0.4, zIndex: way > 0 ? 2 : 0 }),
};

export function EntryView({ id: first, list }: { id: string; list: string[] }) {
  const entries = useApp((s) => s.entries);
  const [id, setId] = useState(first);
  const [way, setWay] = useState(0);
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const many = useApp((s) => Object.keys(s.books).length > 1);
  const [zoom, setZoom] = useState<number>();
  const { shade, onScroll } = useShade(innerWidth * 1.1);
  const e = entries[id];
  const ids = list.filter((x) => entries[x] && !entries[x].deletedAt);
  const at = ids.indexOf(id);
  if (!e) return null;
  const go = (n: number) => { setWay(n); setId(ids[at + n]); };
  const voices = e.media.filter((m) => m.kind === 'audio');
  const pics = visuals(e);
  const d = new Date(e.at);
  const play = (m: Media) => void outside(() => native.playVideo({ file: m.file }));
  const show = (m: Media) => setZoom(pics.indexOf(m));
  const films = pics.filter((m) => m.kind === 'video').length;
  const amount = [pics.length - films && `${pics.length - films} gambar`, films && `${films} video`].filter(Boolean).join(', ');

  return (
    <div className="screen">
      {shade}
      <div className="float">
        <button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button>
        {ids.length > 1 && (
          <span className="flip">
            <button disabled={at <= 0} onClick={() => go(-1)} aria-label="Entri lebih baru"><ChevronLeft size={22} /></button>
            <button disabled={at >= ids.length - 1} onClick={() => go(1)} aria-label="Entri lebih lama"><ChevronRight size={22} /></button>
          </span>
        )}
        <span className="grow" />
        <motion.button className="icon" whileTap={{ scale: 1.35 }} aria-label="Kegemaran" aria-pressed={!!e.fav} onClick={() => saveEntry({ ...e, fav: !e.fav }).catch(fail)}><Heart size={21} fill={e.fav ? '#ff8d70' : 'none'} color={e.fav ? '#ff8d70' : 'currentColor'} /></motion.button>
        <button className="icon" onClick={() => open({ name: 'editor', entry: e, isNew: false })} aria-label="Edit"><Pencil size={20} /></button>
        <button className="icon" onClick={() => setMenu(true)} aria-label="Lagi"><MoreVertical size={21} /></button>
      </div>
      <AnimatePresence mode="popLayout" initial={false} custom={way}>
        <motion.div
          key={id} className="scroll page" onScroll={onScroll} style={{ padding: 0, height: '100%', transformOrigin: 'left center', transformPerspective: 1400 }}
          custom={way} variants={leaf} initial="from" animate="here" exit="to" transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
        >
          <Hero e={e} onMedia={show} />
          <div style={{ padding: '22px 20px calc(var(--bottom) + 32px)', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
            <div className="when">
              <b>{d.getDate()}</b>
              <div className="grow">
                <strong>{MONTHS[d.getMonth()]} {d.getFullYear()}</strong>
                <div className="soft">{weekday(e.at)}, {clock(e.at)}</div>
              </div>
              {e.mood != null && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.2 }} style={{ fontSize: 34 }} aria-label={MOODS[e.mood].name}>{MOODS[e.mood].face}</motion.span>}
            </div>
            {e.place && (
              <button className="row small soft" style={{ gap: 8, alignItems: 'flex-start' }} disabled={e.place.lat == null} onClick={() => native.openLink({ url: `geo:${e.place!.lat},${e.place!.lon}?q=${e.place!.lat},${e.place!.lon}` }).catch(fail)}>
                <MapPin size={17} style={{ flex: 'none', color: 'var(--clay)' }} />
                <span>{e.place.address || e.place.name || `${e.place.lat?.toFixed(4)}, ${e.place.lon?.toFixed(4)}`}</span>
              </button>
            )}
            {e.first && <button className="ribbon" onClick={() => open({ name: 'firsts' })}><span>{e.first.face}</span> Kali pertama{titleOf(e) !== e.first.name && `: ${e.first.name}`}</button>}
            {titleOf(e) && <h1>{titleOf(e)}</h1>}
            {e.title?.trim() && e.prompt && <p className="asked">{e.prompt}</p>}
            {e.text && <p className="prose">{e.text}</p>}
            {pics.length > 1 && (
              <section>
                <h2 className="gallery-title">{amount}</h2>
                <div className="tiles">{pics.map((m) => <Pic key={m.id} m={m} onClick={() => show(m)} />)}</div>
              </section>
            )}
            {voices.map((m) => <VoiceCard key={m.id} m={m} />)}
            {e.songs.map((s, i) => <SongCard key={i} song={s} setLook={(look) => { void saveSettings({ songLook: look }).catch(fail); saveEntry({ ...e, songs: e.songs.map((x, k) => (k === i ? { ...x, look } : x)) }).catch(fail); }} />)}
            {e.links.map((l) => (
              <button key={l.url} className="song" onClick={() => native.openLink({ url: l.url }).catch(fail)}>
                <span className="icon" style={{ background: 'var(--raise)' }}><Link2 size={19} /></span>
                <span className="grow"><strong className="cut" style={{ display: 'block' }}>{new URL(l.url).hostname.replace(/^www\./, '')}</strong><span className="small soft cut" style={{ display: 'block' }}>{l.url}</span></span>
              </button>
            ))}
            {e.tags.length > 0 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{e.tags.map((t) => <span key={t} className="chip small">#{t}</span>)}</div>}
          </div>
        </motion.div>
      </AnimatePresence>
      <AnimatePresence>{zoom != null && <Viewer all={pics} first={zoom} play={play} close={() => setZoom(undefined)} />}</AnimatePresence>
      <Sheet open={menu} close={() => setMenu(false)} title="Entri ini">
        <button className="option" onClick={() => { setMenu(false); open({ name: 'card', id }); }}><GalleryVerticalEnd size={20} /> Buat kad untuk share</button>
        <button className="option" onClick={() => {
          setMenu(false);
          const text = [titleOf(e), `${weekday(e.at)}, ${longDate(e.at)}, ${clock(e.at)}`, e.place?.name, e.text].filter(Boolean).join('\n');
          void outside(() => native.share({ files: e.media.map((m) => m.file), text }));
        }}><Share2 size={20} /> Kongsi cerita dan fail</button>
        {pics.length > 0 && (
          <button className="option" onClick={async () => {
            setMenu(false);
            const ok = await whileBusy('Menyimpan ke galeri', async () => { for (const m of pics) await native.saveToGallery({ file: m.file }); return true; });
            if (ok) toast(`${pics.length} fail dah ada dalam galeri.`);
          }}><Download size={20} /> Simpan media ke galeri</button>
        )}
        {many && <button className="option" onClick={() => { setMenu(false); setMoving(true); }}><FolderInput size={20} /> Pindah ke buku lain</button>}
        <button className="option" style={{ color: 'var(--danger)' }} onClick={() => { setMenu(false); close(); trashEntry(id).catch(fail); }}><Trash2 size={20} /> Buang</button>
      </Sheet>
      <MoveSheet open={moving} close={() => setMoving(false)} from={e.bookId} count={1} done={(to) => { setMoving(false); void moveEntries([id], to).catch(fail); }} />
    </div>
  );
}
