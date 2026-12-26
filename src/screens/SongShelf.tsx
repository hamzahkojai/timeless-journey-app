import { ArrowLeft, BookOpen, ChevronRight, Disc3, ExternalLink, SkipBack, SkipForward } from 'lucide-react';
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue, type PanInfo } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { longDate } from '../lib/dates';
import { amount, t } from '../lib/lang';
import { native } from '../lib/native';
import { discs, type Disc } from '../lib/songs';
import { play, silence, useSound } from '../lib/sound';
import { begin } from '../lib/start';
import { close, fail, heading, live, open, useApp } from '../lib/store';
import { inkOn, useTint } from '../lib/tint';
import type { Entry, Song } from '../lib/types';
import { Sheet, useLayer } from '../ui/kit';
import { Art, artOf, PlayButton, urlOf } from '../ui/Song';
import { NEEDLE, Turntable } from '../ui/Turntable';

/** How far apart the covers stand, in pixels. */
const STEP = 118;
const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;
const ease = [0.2, 0.8, 0.2, 1] as const;

/** The narrow side of a record, as it shows on the shelf. */
export function Spine({ disc: { song } }: { disc: Disc }) {
  const color = useTint(artOf(song), song.title);
  // Real records are not all as thick or as tall.
  const odd = (song.title.length * 7 + (song.artist?.length ?? 3) * 5) % 9;
  const roomy = song.artist && song.title.length * 7.5 + song.artist.length * 5.5 < 126;
  return (
    <span className="spine" style={{ '--c': color, color: inkOn(color), width: 31 + odd, height: `${100 - (odd % 4)}%` } as CSSProperties}>
      <b>{song.title}</b>{roomy && <small>{song.artist}</small>}
    </span>
  );
}

function CoverAt({ disc, i, pos, onTap }: { disc: Disc; i: number; pos: MotionValue<number>; onTap: () => void }) {
  const near = (p: number) => Math.max(-1, Math.min(1, i - p));
  const x = useTransform(pos, (p) => (i - p) * STEP + near(p) * 30);
  const scale = useTransform(pos, (p) => 1 - Math.abs(near(p)) * 0.34);
  const rotateY = useTransform(pos, (p) => near(p) * -20);
  return <motion.button className="covercard" style={{ x, scale, rotateY }} onClick={onTap} aria-label={t(`Main ${disc.song.title}`, `Play ${disc.song.title}`)}><Art url={artOf(disc.song)} /></motion.button>;
}

/** Every song in the journal as a record. Tapping one takes it out and plays it, and leads back to its entries. */
export function SongShelf() {
  const entries = useApp((s) => s.entries);
  const list = useMemo(() => discs(live(entries)), [entries]);
  const [cur, setCur] = useState(0);
  const [picked, setPicked] = useState<{ key: string; from: { x: number; y: number; scale: number } }>();
  const [choose, setChoose] = useState(false);
  const pos = useMotionValue(0);
  const stage = useRef<HTMLDivElement>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const spines = useRef(new Map<string, HTMLElement>());
  const timer = useRef(0);
  const held = useRef(0);
  const swiped = useRef(false);
  const [size, setSize] = useState(300);

  const last = list.length - 1;
  const now = Math.min(cur, Math.max(0, last));
  const at = picked ? list.findIndex((d) => d.key === picked.key) : -1;
  const up = at >= 0 ? list[at] : undefined;
  const shown = up ?? list[now];
  const url = up ? urlOf(up.song) : '';
  const on = useSound((s) => !!url && s.on && s.url === url);
  const tint = useTint(shown ? artOf(shown.song) : '', shown?.song.title ?? '');

  useMotionValueEvent(pos, 'change', (p) => setCur(Math.max(0, Math.min(last, Math.round(p)))));
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => setSize(Math.min(el.clientWidth * 0.84, el.clientHeight * 1.3, 460));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [!list.length]);
  useEffect(() => () => { clearTimeout(timer.current); silence(); }, []);

  const reveal = (i: number, how: ScrollBehavior) => {
    const el = list[i] && spines.current.get(list[i].key), box = shelf.current;
    if (!el || !box) return;
    const left = el.offsetLeft - box.scrollLeft;
    if (left < 46 || left > box.clientWidth - 86) box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + 18, behavior: how });
  };
  useEffect(() => { if (!picked) reveal(now, 'smooth'); }, [now]);

  const goTo = (i: number) => {
    const to = Math.max(0, Math.min(last, i));
    // From far away it would race past every cover in between.
    if (Math.abs(to - pos.get()) > 9) pos.set(to - Math.sign(to - pos.get()) * 5);
    animate(pos, to, SPRING);
  };
  const putBack = () => {
    clearTimeout(timer.current);
    silence();
    setPicked(undefined);
  };
  const pick = (i: number) => {
    const d = list[i];
    if (!d) return;
    clearTimeout(timer.current);
    silence();
    reveal(i, 'instant');
    const a = spines.current.get(d.key)!.getBoundingClientRect(), b = stage.current!.getBoundingClientRect();
    // The cover stands left of the middle, to leave room for its record.
    setPicked({ key: d.key, from: { x: a.left + a.width / 2 - (b.left + b.width / 2 - size * 0.16), y: a.top + a.height / 2 - (b.top + b.height / 2), scale: a.height / (size * 0.68) } });
    goTo(i);
    const sound = urlOf(d.song);
    if (sound) timer.current = window.setTimeout(() => play(sound, d.song.start), NEEDLE);
  };
  useLayer(putBack, !!up);

  const visit = (e: Entry, d: Disc) => {
    clearTimeout(timer.current);
    setChoose(false);
    open({ name: 'entry', id: e.id, list: d.entries.map((x) => x.id) });
  };

  const panStart = () => { held.current = pos.get(); swiped.current = true; };
  const pan = (_: unknown, i: PanInfo) => { if (!up) pos.set(Math.max(-0.4, Math.min(last + 0.4, held.current - i.offset.x / STEP))); };
  const panEnd = (_: unknown, i: PanInfo) => {
    // The tap that ends a swipe comes right after it.
    setTimeout(() => { swiped.current = false; }, 60);
    if (!up) return goTo(Math.round(pos.get() - (i.velocity.x * 0.16) / STEP));
    if (i.offset.y > 70 && i.offset.y > Math.abs(i.offset.x)) return putBack();
    if (Math.abs(i.offset.x) > 50) pick(at + (i.offset.x < 0 ? 1 : -1));
  };
  const tap = (run: () => void) => () => { if (!swiped.current) run(); };

  const song = shown?.song;
  return (
    <div className="screen rack" style={{ '--tint': tint } as CSSProperties}>
      <div className="bar">
        <button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><h2 className="grow">{t('Rak lagu', 'Record shelf')}</h2>
        {list.length > 0 && <span className="small soft" style={{ paddingRight: 8 }}>{amount(list.length, 'lagu', 'song')}</span>}
      </div>
      {!shown || !song ? (
        <div className="empty" style={{ margin: 'auto 0' }}>
          <Disc3 size={54} /><h2>{t('Rak ni masih kosong', 'This shelf is still empty')}</h2><p>{t('Setiap lagu yang kau letak dalam entri akan jadi satu piring hitam kat sini.', 'Every song you add to an entry becomes a record here.')}</p>
          <button className="btn gold" onClick={() => begin('write').catch(fail)}>{t('Tulis entri', 'Write an entry')}</button>
        </div>
      ) : (
        <>
          <motion.div className="rackstage" ref={stage} style={{ '--w': `${size}px` } as CSSProperties} onPanStart={panStart} onPan={pan} onPanEnd={panEnd}>
            <motion.div className="covers" inert={!!up} animate={up ? { opacity: 0, scale: 0.9, y: -16 } : { opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.32, ease }}>
              {list.map((d, i) => Math.abs(i - now) <= 4 && <CoverAt key={d.key} disc={d} i={i} pos={pos} onTap={tap(() => pick(i))} />)}
            </motion.div>
            <AnimatePresence>{up && picked && <Turntable key={up.key} song={up.song} on={on} from={picked.from} onTap={tap(putBack)} />}</AnimatePresence>
          </motion.div>

          <div className="rackinfo">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={(up ? 'up' : '') + shown.key} className={up ? 'told' : 'told idle'} initial={{ opacity: 0, y: up ? 22 : 6 }} animate={{ opacity: 1, y: 0, transition: { delay: up ? 0.7 : 0, duration: up ? 0.45 : 0.18, ease } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
                {up && <p className="singer">{song.artist ?? t('Lagu sendiri', 'My own song')}</p>}
                <h1>{song.title}</h1>
                {!up && <p className="soft cut">{song.artist ?? t('Lagu sendiri', 'My own song')}</p>}
                <p className="small soft">{shown.entries.length > 1 ? t(`Dalam ${shown.entries.length} entri, terbaru ${longDate(shown.entries[0].at)}`, `In ${shown.entries.length} entries, latest ${longDate(shown.entries[0].at)}`) : t(`Dari entri ${longDate(shown.entries[0].at)}`, `From ${longDate(shown.entries[0].at)}`)}</p>
              </motion.div>
            </AnimatePresence>
            {up ? (
              <motion.div className="row rackplay" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.85, duration: 0.4, ease }}>
                <button className="icon" disabled={at === 0} onClick={() => pick(at - 1)} aria-label={t('Lagu sebelum', 'Previous song')}><SkipBack size={21} fill="currentColor" /></button>
                {url ? <PlayButton url={url} start={song.start} /> : <span className="small soft">{t('Tak ada bunyi', 'No sound')}</span>}
                <button className="icon" disabled={at === last} onClick={() => pick(at + 1)} aria-label={t('Lagu lepas ni', 'Next song')}><SkipForward size={21} fill="currentColor" /></button>
                <span className="grow" />
                {song.url && <button className="icon" aria-label={t('Buka lagu penuh', 'Open the full song')} onClick={() => native.openLink({ url: song.url! }).catch(fail)}><ExternalLink size={19} /></button>}
                <button className="btn gold small" onClick={() => (up.entries.length > 1 ? setChoose(true) : visit(up.entries[0], up))}><BookOpen size={17} /> {t('Buka entri', 'Open entry')}</button>
              </motion.div>
            ) : <p className="small soft hint">{t('Tekan satu piring untuk dengar', 'Tap a record to listen')}</p>}
          </div>

          <div className="records">
            <div className="spines" ref={shelf}>
              {list.map((d, i) => (
                <motion.button
                  key={d.key} ref={(el) => { if (el) spines.current.set(d.key, el); else spines.current.delete(d.key); }} className={'slotted' + (i === last && i > 1 && list.length < 8 ? ' lean' : '')} aria-label={d.song.title} onClick={() => (up?.key === d.key ? putBack() : pick(i))}
                  initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.12 + Math.min(i, 14) * 0.03, type: 'spring', stiffness: 320, damping: 22 }}
                ><span className={'lift' + (up?.key === d.key ? ' up' : !up && i === now ? ' near' : '')}><Spine disc={d} /></span></motion.button>
              ))}
              {list.length < 7 && <Plant />}
            </div>
            <i className="plank" />
          </div>
        </>
      )}
      <Sheet open={choose && !!up} close={() => setChoose(false)} title={t('Lagu ni ada dalam', 'This song is in')}>
        {up?.entries.map((e) => (
          <button key={e.id} className="option" onClick={() => visit(e, up)}><span className="grow"><strong>{heading(e) || t('Tanpa tajuk', 'Untitled')}</strong><br /><span className="small soft">{longDate(e.at)}</span></span><ChevronRight size={20} /></button>
        ))}
      </Sheet>
    </div>
  );
}

/** Keeps a shelf with only a few records from looking bare. */
const Plant = () => (
  <svg className="plant" viewBox="0 0 80 120" aria-hidden="true">
    <g fill="none" stroke="#4f8a5f" strokeWidth="3" strokeLinecap="round"><path d="M40 84C38 60 30 44 16 34" /><path d="M40 84c0-28 2-44 4-62" /><path d="M40 84c4-22 12-36 26-42" /></g>
    <path d="M16 34C2 34-2 22 4 12c12 2 18 10 12 22Z" fill="#6fae7c" /><path d="M44 24C32 18 34 4 44 0c10 6 12 18 0 24Z" fill="#83bf8c" /><path d="M66 42c-4-12 2-22 14-24 4 12-2 22-14 24Z" fill="#5f9e70" /><path d="M31 56c-13 3-20-4-21-14 12-2 20 4 21 14Z" fill="#7cb886" /><path d="M45 58c0-12 8-18 19-16 0 11-8 17-19 16Z" fill="#74b080" />
    <path d="M20 82h40l-5 38H25Z" fill="#f1e2c4" /><path d="M18 78h44v9H18Z" fill="#fbf0d8" /><path d="M48 87h11l-4.500 33H45Z" fill="#0000001c" />
  </svg>
);

/** A song that was just chosen for an entry comes out of its cover, then makes way. */
export function Unveil({ song, done }: { song: Song; done: () => void }) {
  useLayer(done);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const down = setTimeout(() => setOn(true), 1000), end = setTimeout(done, 2700);
    return () => { clearTimeout(down); clearTimeout(end); };
  }, []);
  const w = Math.min(innerWidth * 0.8, 420);
  return (
    <motion.div className="unveil" style={{ '--w': `${w}px` } as CSSProperties} onClick={done} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
      <div className="rackstage"><Turntable song={song} on={on} from={{ x: 0, y: innerHeight * 0.45, scale: 0.5 }} /></div>
      <motion.div className="told" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75, duration: 0.45, ease }}><h1>{song.title}</h1>{song.artist && <p>{song.artist}</p>}</motion.div>
    </motion.div>
  );
}
