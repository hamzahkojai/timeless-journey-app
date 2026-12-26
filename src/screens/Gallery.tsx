import { ArrowLeft, Check, ChevronDown, Clapperboard, FolderOpen, Heart, Image, ImageOff, Images, Play, Search, X, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DAYS, MONTHS, length, longDate } from '../lib/dates';
import { t } from '../lib/lang';
import { native, onPhone, pathUrl, type Album, type GalleryItem } from '../lib/native';
import { COLS, GAP, HEAD, heightOf, rowAt, rows } from '../lib/rows';
import { away, outside, useGallery } from '../lib/start';
import { fail } from '../lib/store';
import { useWide } from '../lib/wide';
import { forget, late, thumbNow, want } from '../lib/thumbs';
import { Loop, useLayer } from '../ui/kit';
import { Slider } from '../ui/Slider';
import { Viewer } from '../ui/Viewer';

/** The first photos come at once. The rest of the list follows in big parts, so that the handle at the side reaches the oldest photo. */
const PAGE = 120;
const REST = 2000;
/** How far above and below the screen the photos are drawn already. */
const AHEAD = 700;
/** How many photos can be swiped through, each way, from the one that was opened. */
const NEAR = 400;

function Tile({ g, n, pick, look, lost }: { g: GalleryItem; n: number; pick: () => void; look: () => void; lost: () => void }) {
  const [url, setUrl] = useState(() => thumbNow(g.uri));
  const [bad, setBad] = useState(false);
  const whole = onPhone && g.kind === 'image' ? pathUrl(g.uri) : '';
  /** Without a preview, a photo shows its own file. Only when that fails too is the tile lost. */
  const miss = () => {
    forget(g.uri);
    if (whole && url !== whole) return setUrl(whole);
    setBad(true);
    lost();
  };
  useEffect(() => (url ? undefined : want(g.uri, setUrl, miss)), []);
  return (
    <div className="pic" style={{ aspectRatio: '1' }}>
      <button className="look" onClick={look} aria-label={g.kind === 'video' ? t('Tengok video', 'View video') : t('Tengok gambar', 'View photo')}>
      {bad && <ImageOff size={24} style={{ position: 'absolute', inset: 0, margin: 'auto', opacity: 0.5 }} />}
      {url && !bad && <img src={url} alt="" decoding="async" onError={miss} style={{ transform: n ? 'scale(0.86)' : undefined, transition: 'transform 0.2s' }} />}
      {g.kind === 'video' && <span className="tag"><Play size={11} fill="currentColor" />{length(g.duration)}</span>}
      </button>
      <button className="tick" onClick={pick} aria-pressed={n > 0} aria-label={t('Pilih', 'Select')}><span className={'pick' + (n ? ' on' : '')}>{n || ''}</span></button>
    </div>
  );
}

const GROUPS: Record<string, [string, LucideIcon]> = { all: [t('Terkini', 'Recent'), Images], liked: [t('Kegemaran', 'Favourites'), Heart], image: [t('Gambar', 'Photos'), Image], video: [t('Video', 'Videos'), Clapperboard] };
const nameOf = (a: Album) => GROUPS[a.id]?.[0] ?? a.name ?? t('Lain-lain', 'Other');
const many = new Intl.NumberFormat('ms-MY');

function CoverPic({ uri }: { uri: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let off = false;
    native.galleryThumb({ uri }).then((r) => !off && setUrl(pathUrl(r.path))).catch(() => {});
    return () => { off = true; };
  }, [uri]);
  return <span className="pic">{url && <motion.img src={url} alt="" onError={() => setUrl('')} initial={{ opacity: 0 }} animate={{ opacity: 1 }} />}</span>;
}

/** All albums of the phone, over the photos. */
function Albums({ albums, now, pick, was }: { albums: Album[]; now: string; pick: (id: string) => void; was: { q: string; top: number } }) {
  const box = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(was.q);
  // Coming back from an album, the list is where it was left.
  useLayoutEffect(() => { box.current!.scrollTop = was.top; }, []);
  const term = q.trim().toLowerCase();
  const own = albums.filter((a) => !GROUPS[a.id] && nameOf(a).toLowerCase().includes(term));
  return (
    <motion.div className="albums scroll" ref={box} onScroll={(e) => { was.top = e.currentTarget.scrollTop; }} initial={{ y: '-6%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-6%', opacity: 0 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
      <div className="rounds">
        {albums.filter((a) => GROUPS[a.id]).map((a) => {
          const Icon = GROUPS[a.id][1];
          return <button key={a.id} className={a.id === now ? 'on' : ''} onClick={() => pick(a.id)}><i><Icon size={24} /></i><span>{nameOf(a)}</span><span className="soft">{many.format(a.count)}</span></button>;
        })}
      </div>
      <label className="field row"><Search size={19} /><input placeholder={t('Cari album', 'Search albums')} aria-label={t('Cari album', 'Search albums')} value={q} onChange={(e) => { was.q = e.target.value; setQ(e.target.value); }} /></label>
      <div className="shelfs">
        {own.map((a) => <button key={a.id} className={a.id === now ? 'on' : ''} onClick={() => pick(a.id)}><CoverPic uri={a.cover} /><b className="cut">{nameOf(a)}</b><span className="small soft">{many.format(a.count)}</span></button>)}
      </div>
      {!own.length && <p className="soft" style={{ textAlign: 'center', padding: 24 }}>{t('Tak ada album nama tu.', 'No album with that name.')}</p>}
    </motion.div>
  );
}

/** Every photo and video on the phone, by album and by day. */
export function Gallery({ done }: { done: (uris: string[]) => void }) {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [info, setInfo] = useState<{ access: string; albums: Album[] }>();
  const [album, setAlbum] = useState('all');
  const [browsing, setBrowsing] = useState(false);
  const [big, setBig] = useState<number>();
  const page = useRef<HTMLDivElement>(null);
  const [lost, setLost] = useState<Set<string>>(new Set());
  const [chosen, setChosen] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(innerWidth);
  const tablet = useWide();
  const [tall, setTall] = useState(innerHeight);
  const [top, setTop] = useState(0);
  /** Goes up with every album that is opened, so a late answer for the one before is dropped. */
  const turn = useRef(0);
  const finish = (uris: string[]) => {
    useGallery.setState({ job: undefined });
    done(uris);
  };
  const was = useRef({ q: '', top: 0 });
  // One step at a time: an album goes back to all albums, those to the newest photos, and only then the picker closes.
  const step = () => {
    if (browsing) void show('all');
    else if (album !== 'all' && info?.albums.length) setBrowsing(true);
    else finish([]);
  };
  useLayer(step);
  const inside = browsing || album !== 'all';
  const fill = async (id: string) => {
    const mine = ++turn.current;
    let all: GalleryItem[] = [];
    for (let count = PAGE; ; count = REST) {
      const { items: part } = await native.galleryPage({ album: id, from: all.length, count });
      if (turn.current !== mine) return;
      all = [...all, ...part];
      // Shown at the start and at the end, so the list doesn't keep growing under the finger.
      if (count === PAGE || part.length < count) setItems(all);
      if (part.length < count) return;
    }
  };
  const load = async (more = false) => {
    away.on = true;
    try {
      const r = await native.openGallery({ more });
      setAlbum('all');
      setInfo(r);
      void fill('all').catch(fail);
    } catch (e) {
      fail(e);
      setInfo({ access: 'none', albums: [] });
    } finally {
      setTimeout(() => (away.on = false), 1500);
    }
  };
  useEffect(() => void load(), []);
  const show = async (id: string) => {
    setBrowsing(false);
    if (id === album) return;
    setAlbum(id);
    setItems([]);
    page.current?.scrollTo(0, 0);
    await fill(id).catch(fail);
  };
  const open = info?.albums.find((a) => a.id === album);
  const toggle = (uri: string) => setChosen((c) => (c.includes(uri) ? c.filter((u) => u !== uri) : [...c, uri]));
  const find = async (g: GalleryItem) => {
    const small = await late(native.galleryThumb({ uri: g.uri }), 15_000).then((r) => pathUrl(r.path)).catch(() => '');
    return { full: onPhone ? pathUrl(g.uri) : small, small: !onPhone && g.kind === 'video' ? '' : small };
  };
  useEffect(() => {
    const o = new ResizeObserver(() => {
      setWide(page.current!.clientWidth);
      setTall(page.current!.clientHeight);
    });
    o.observe(page.current!);
    return () => o.disconnect();
  }, []);
  // A tablet has room for more photos on a line.
  const cols = tablet ? Math.max(COLS, Math.round(wide / 150)) : COLS;
  const cell = (wide - GAP * (cols - 1)) / cols;
  const lines = useMemo(() => rows(items, cell, cols), [items, cell, cols]);
  // Only a new line on the screen draws the page again, not every pixel.
  const moved = () => setTop(Math.floor((page.current!.scrollTop - list.current!.offsetTop) / HEAD) * HEAD);
  const drawn = lines.slice(rowAt(lines, top - AHEAD), rowAt(lines, top + tall + AHEAD) + 1);
  const month = (y: number) => {
    const r = lines[rowAt(lines, y - list.current!.offsetTop + tall / 3)];
    if (!r) return '';
    const d = new Date(r.items[0].at);
    return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  };
  const near = big == null ? 0 : Math.max(0, big - NEAR);
  const shots = useMemo(() => (big == null ? [] : items.slice(near, big + NEAR).map((g) => ({ ...g, id: g.uri }))), [items, big]);
  const files = async () => {
    const r = await outside(() => native.pickFiles({ type: 'media', multiple: true }));
    if (r?.uris.length) finish(r.uris);
  };
  return (
    <motion.div className="screen" style={{ zIndex: 24 }} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ duration: 0.34, ease: [0.2, 0.8, 0.2, 1] }}>
      <div className="bar">
        <button className="icon" onClick={step} aria-label={inside ? t('Kembali', 'Back') : t('Tutup', 'Close')}>{inside ? <ArrowLeft /> : <X />}</button>
        <button className="grow which" disabled={!open} aria-expanded={browsing} onClick={() => setBrowsing(!browsing)}>
          <h2 className="cut">{open ? nameOf(open) : t('Pilih gambar', 'Choose a photo')}</h2>
          {open && <motion.span animate={{ rotate: browsing ? 180 : 0 }} style={{ display: 'grid' }}><ChevronDown size={20} /></motion.span>}
        </button>
        {chosen.length > 0 && <button className="chip on" onClick={() => setChosen([])} aria-label={t('Kosongkan pilihan', 'Clear selection')}>{chosen.length} <X size={14} /></button>}
        <button className="icon" onClick={files} aria-label={t('Pilih dari fail', 'Choose from files')}><FolderOpen size={21} /></button>
      </div>
      {!!info?.albums.length && (
        <div className="hscroll quick">
          <button className="chip" onClick={() => setBrowsing(!browsing)}><FolderOpen size={16} /> {t('Semua album', 'All albums')}</button>
          {info.albums.slice(0, 14).map((a) => <button key={a.id} className={'chip' + (a.id === album ? ' on' : '')} aria-pressed={a.id === album} onClick={() => show(a.id)}>{nameOf(a)}</button>)}
        </div>
      )}
      <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex' }}>
      <AnimatePresence>{browsing && info && <Albums albums={info.albums} now={album} pick={show} was={was.current} />}</AnimatePresence>
      <div className="scroll" ref={page} onScroll={moved} style={{ paddingBottom: 'calc(var(--bottom) + 100px)' }}>
        {!info && <div className="empty"><Loop size={90} /></div>}
        {info?.access === 'some' && <button className="card row" style={{ width: '100%', padding: 14, marginBottom: 6 }} onClick={() => load(true)}><span className="grow small">{t('Kau benarkan sebahagian gambar sahaja.', 'You\'ve allowed only some photos.')}</span><strong className="small">{t('Pilih lagi', 'Choose more')}</strong></button>}
        {info?.access === 'none' && <div className="empty"><h2>{t('Galeri belum dibenarkan', 'No access to your gallery yet')}</h2><p>{t('Benarkan dalam Tetapan telefon, atau pilih melalui fail.', 'Allow it in your phone\'s Settings, or choose from files.')}</p><button className="btn gold" onClick={files}>{t('Pilih dari fail', 'Choose from files')}</button></div>}
        {info && info.access !== 'none' && !info.albums.length && <div className="empty"><p>{t('Tak ada gambar di sini.', 'No photos here.')}</p></div>}
        {lost.size > 3 && <button className="card row" style={{ width: '100%', padding: 14 }} onClick={files}><span className="grow small">{t('Sebahagian gambar tak dapat dipaparkan.', 'Some photos can\'t be shown.')}</span><strong className="small">{t('Buka galeri telefon', 'Open phone gallery')}</strong></button>}
        <div ref={list} className="photolines" style={{ height: heightOf(lines) }}>
          {drawn.map((d) => d.head ? (
            <div key={'day' + d.from} className="row" style={{ top: d.top, height: d.tall }}>
              <h3 className="grow cut">{DAYS[new Date(d.items[0].at).getDay()]}, {longDate(d.items[0].at)}</h3>
              <button className="small soft" style={{ padding: 8 }} onClick={() => {
                const uris = d.items.map((i) => i.uri);
                const all = uris.every((u) => chosen.includes(u));
                setChosen(all ? chosen.filter((u) => !uris.includes(u)) : [...new Set([...chosen, ...uris])]);
              }}>{d.items.every((i) => chosen.includes(i.uri)) ? t('Nyahpilih', 'Deselect') : t('Pilih semua', 'Select all')}</button>
            </div>
          ) : (
            <div key={d.items[0].uri} className="grid" style={{ top: d.top, gridTemplateColumns: `repeat(${cols}, 1fr)` }}>{d.items.map((g, i) => <Tile key={g.uri} g={g} lost={() => setLost((x) => new Set(x).add(g.uri))} n={chosen.indexOf(g.uri) + 1} pick={() => toggle(g.uri)} look={() => setBig(d.from + i)} />)}</div>
          ))}
        </div>
      </div>
      {!browsing && <Slider page={page} size={heightOf(lines)} label={month} />}
      </div>
      {chosen.length > 0 && !browsing && (
        <motion.button className="btn gold low" initial={{ y: 80 }} animate={{ y: 0 }} onClick={() => finish(chosen)} style={{ position: 'absolute', left: 18, right: 18, bottom: 'calc(var(--bottom) + 18px)', minHeight: 56, borderRadius: 28, boxShadow: '0 8px 24px #0007' }}><Check size={20} /> {t('Masukkan', 'Add')} {chosen.length}</motion.button>
      )}
      <AnimatePresence>
        {big != null && (
          <Viewer
            all={shots} first={big - near} from={near} total={open?.count} find={find} close={() => setBig(undefined)}
            play={(g) => void outside(() => native.playVideo({ uri: g.uri }))}
            foot={(g) => {
              const k = chosen.indexOf(g.uri) + 1;
              return (
                <>
                  <button className={'btn grow' + (k ? '' : ' gold')} aria-pressed={k > 0} onClick={() => toggle(g.uri)}><span className={'pick' + (k ? ' on' : '')}>{k || ''}</span>{k ? t('Dah dipilih', 'Selected') : t('Pilih yang ni', 'Select this one')}</button>
                  {chosen.length > 0 && <button className="btn gold" onClick={() => finish(chosen)}><Check size={20} /> {t('Masukkan', 'Add')} {chosen.length}</button>}
                </>
              );
            }}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
