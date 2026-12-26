import { ArrowLeft, ChevronLeft, ChevronRight, Download, FolderInput, GalleryVerticalEnd, Heart, Link2, MapPin, MoreVertical, Pencil, Share2, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { memo, useMemo, useRef, useState, type UIEvent } from 'react';
import { clock, longDate, MONTHS, weekday } from '../lib/dates';
import { firstName } from '../lib/firsts';
import { amount, t } from '../lib/lang';
import { native } from '../lib/native';
import { MOODS } from '../lib/prompts';
import { silence } from '../lib/sound';
import { outside } from '../lib/start';
import { close, fail, live, moveEntries, open, saveEntry, saveSettings, titleOf, toast, trashEntry, useApp, visuals, whileBusy } from '../lib/store';
import type { Entry, Media } from '../lib/types';
import { useWide } from '../lib/wide';
import { Sheet, useShade } from '../ui/kit';
import { PageTurn, type Turner } from '../ui/PageTurn';
import { Hero, Pic, VoiceCard } from '../ui/pieces';
import { SongCard } from '../ui/Song';
import { Viewer } from '../ui/Viewer';
import { MoveSheet } from './MoveSheet';

/** One entry from top to bottom, as a page that can be turned. */
const EntryPage = memo(({ e, onScroll, show }: { e: Entry; onScroll?: (ev: UIEvent<HTMLElement>) => void; show: (at: number) => void }) => {
  const pics = visuals(e);
  const voices = e.media.filter((m) => m.kind === 'audio');
  const d = new Date(e.at);
  const look = (m: Media) => show(pics.indexOf(m));
  const films = pics.filter((m) => m.kind === 'video').length;
  const media = [pics.length - films && amount(pics.length - films, 'gambar', 'photo'), films && amount(films, 'video', 'video')].filter(Boolean).join(', ');
  return (
    <div className="scroll page" data-entry={e.id} onScroll={onScroll} style={{ padding: 0, height: '100%' }}>
      <Hero e={e} onMedia={look} />
      <div className="told-all">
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
        {e.first && <button className="ribbon" onClick={() => open({ name: 'firsts' })}><span>{e.first.face}</span> {t('Kali pertama', 'First time')}{titleOf(e) !== firstName(e.first) && `: ${firstName(e.first)}`}</button>}
        {titleOf(e) && <h1>{titleOf(e)}</h1>}
        {e.title?.trim() && e.prompt && <p className="asked">{e.prompt}</p>}
        {e.text && <p className="prose">{e.text}</p>}
        {e.songs.map((s, i) => <SongCard key={i} song={s} setLook={(look) => { void saveSettings({ songLook: look }).catch(fail); saveEntry({ ...e, songs: e.songs.map((x, k) => (k === i ? { ...x, look } : x)) }).catch(fail); }} />)}
        {pics.length > 1 && (
          <section>
            <h2 className="gallery-title">{media}</h2>
            <div className="tiles">{pics.map((m) => <Pic key={m.id} m={m} onClick={() => look(m)} />)}</div>
          </section>
        )}
        {voices.map((m) => <VoiceCard key={m.id} m={m} />)}
        {e.links.map((l) => (
          <button key={l.url} className="song" onClick={() => native.openLink({ url: l.url }).catch(fail)}>
            <span className="icon" style={{ background: 'var(--raise)' }}><Link2 size={19} /></span>
            <span className="grow"><strong className="cut" style={{ display: 'block' }}>{new URL(l.url).hostname.replace(/^www\./, '')}</strong><span className="small soft cut" style={{ display: 'block' }}>{l.url}</span></span>
          </button>
        ))}
        {e.tags.length > 0 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{e.tags.map((t) => <span key={t} className="chip small">#{t}</span>)}</div>}
      </div>
    </div>
  );
});

export function EntryView({ id: first, list }: { id: string; list: string[] }) {
  const entries = useApp((s) => s.entries);
  const [id, setId] = useState(first);
  const turner = useRef<Turner>(null);
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const many = useApp((s) => Object.keys(s.books).length > 1);
  const [zoom, setZoom] = useState<number>();
  const wide = useWide();
  const { shade, onScroll } = useShade(wide === 2 ? 12 : wide ? innerHeight * 0.55 : innerWidth * 1.1);
  const e = entries[id];
  // Opened on its own, such as from the widget or right after writing: the rest of its book is one swipe away.
  const ids = useMemo(() => {
    const all = list.length > 1 || !entries[first] ? list : live(entries, entries[first].bookId).map((x) => x.id);
    // One that was just thrown away stays in sight while the screen closes.
    return (all.includes(id) ? all : [id]).filter((x) => x === id || (entries[x] && !entries[x].deletedAt));
  }, [list, entries, first, id]);
  const at = ids.indexOf(id);
  if (!e) return null;
  const turn = (next: string) => {
    // The page that was left goes back to its beginning, for when it is opened again.
    silence();
    const old = document.querySelector(`.page[data-entry="${id}"]`);
    old?.scrollTo({ top: 0 });
    old?.querySelector('.slides')?.scrollTo({ left: 0 });
    onScroll({ currentTarget: document.querySelector<HTMLElement>(`.page[data-entry="${next}"]`)! });
    setId(next);
  };
  const pics = visuals(e);
  const play = (m: Media) => void outside(() => native.playVideo({ file: m.file }));

  return (
    <div className="screen">
      {shade}
      <div className="float">
        <button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button>
        {ids.length > 1 && (
          <span className="flip">
            <button disabled={at <= 0} onClick={() => turner.current?.go(-1)} aria-label={t('Entri lebih baru', 'Newer entry')}><ChevronLeft size={22} /></button>
            <button disabled={at >= ids.length - 1} onClick={() => turner.current?.go(1)} aria-label={t('Entri lebih lama', 'Older entry')}><ChevronRight size={22} /></button>
          </span>
        )}
        <span className="grow" />
        <motion.button className="icon" whileTap={{ scale: 1.35 }} aria-label={t('Kegemaran', 'Favourite')} aria-pressed={!!e.fav} onClick={() => saveEntry({ ...e, fav: !e.fav }).catch(fail)}><Heart size={21} fill={e.fav ? '#ff8d70' : 'none'} color={e.fav ? '#ff8d70' : 'currentColor'} /></motion.button>
        <button className="icon" onClick={() => open({ name: 'editor', entry: e, isNew: false })} aria-label="Edit"><Pencil size={20} /></button>
        <button className="icon" onClick={() => setMenu(true)} aria-label={t('Lagi', 'More')}><MoreVertical size={21} /></button>
      </div>
      <PageTurn
        ref={turner} ids={ids} id={id} turned={turn}
        page={(x, on) => <EntryPage e={entries[x]} onScroll={on ? onScroll : undefined} show={setZoom} />}
      />
      <AnimatePresence>{zoom != null && <Viewer all={pics} first={zoom} play={play} close={() => setZoom(undefined)} />}</AnimatePresence>
      <Sheet open={menu} close={() => setMenu(false)} title={t('Entri ini', 'This entry')}>
        <button className="option" onClick={() => { setMenu(false); open({ name: 'card', id }); }}><GalleryVerticalEnd size={20} /> {t('Buat kad untuk share', 'Make a card to share')}</button>
        <button className="option" onClick={() => {
          setMenu(false);
          const text = [titleOf(e), `${weekday(e.at)}, ${longDate(e.at)}, ${clock(e.at)}`, e.place?.name, e.text].filter(Boolean).join('\n');
          void outside(() => native.share({ files: e.media.map((m) => m.file), text }));
        }}><Share2 size={20} /> {t('Kongsi cerita dan fail', 'Share story and files')}</button>
        {pics.length > 0 && (
          <button className="option" onClick={async () => {
            setMenu(false);
            const ok = await whileBusy(t('Menyimpan ke galeri', 'Saving to gallery'), async () => { for (const m of pics) await native.saveToGallery({ file: m.file }); return true; });
            if (ok) toast(t(`${pics.length} fail dah ada dalam galeri.`, `${amount(pics.length, '', 'file')} saved to your gallery.`));
          }}><Download size={20} /> {t('Simpan media ke galeri', 'Save media to gallery')}</button>
        )}
        {many && <button className="option" onClick={() => { setMenu(false); setMoving(true); }}><FolderInput size={20} /> {t('Pindah ke buku lain', 'Move to another book')}</button>}
        <button className="option" style={{ color: 'var(--danger)' }} onClick={() => { setMenu(false); close(); trashEntry(id).catch(fail); }}><Trash2 size={20} /> {t('Buang', 'Delete')}</button>
      </Sheet>
      <MoveSheet open={moving} close={() => setMoving(false)} from={e.bookId} count={1} done={(to) => { setMoving(false); void moveEntries([id], to).catch(fail); }} />
    </div>
  );
}
