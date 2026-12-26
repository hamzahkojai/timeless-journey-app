import { ArrowLeft, Check, ChevronDown, Clapperboard, FolderOpen, Heart, Image, ImageOff, Images, Play, Search, X, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DAYS, dayKey, length, longDate } from '../lib/dates';
import { t } from '../lib/lang';
import { native, onPhone, pathUrl, type Album, type GalleryItem } from '../lib/native';
import { away, outside, useGallery } from '../lib/start';
import { fail } from '../lib/store';
import { Loop, useLayer } from '../ui/kit';
import { Viewer } from '../ui/Viewer';

const PAGE = 120;

const late = <T,>(job: Promise<T>, ms: number) => Promise.race([job, new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), ms))]);

function Tile({ g, n, pick, look, lost }: { g: GalleryItem; n: number; pick: () => void; look: () => void; lost: () => void }) {
  const [url, setUrl] = useState('');
  const [bad, setBad] = useState(false);
  const whole = onPhone && g.kind === 'image' ? pathUrl(g.uri) : '';
  /** Without a preview, a photo shows its own file. Only when that fails too is the tile lost. */
  const miss = () => {
    if (whole && url !== whole) return setUrl(whole);
    setBad(true);
    lost();
  };
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let off = false;
    const o = new IntersectionObserver((x) => {
      if (!x[0].isIntersecting) return;
      o.disconnect();
      late(native.galleryThumb({ uri: g.uri }), 15_000).then((r) => !off && setUrl(pathUrl(r.path))).catch(() => !off && miss());
    }, { rootMargin: '400px' });
    o.observe(box.current!);
    return () => { off = true; o.disconnect(); };
  }, []);
  return (
    <div ref={box} className="pic" style={{ aspectRatio: '1' }}>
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
  const [lost, setLost] = useState(0);
  const [chosen, setChosen] = useState<string[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const loading = useRef(false);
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
  const load = async (more = false) => {
    away.on = true;
    try {
      const r = await native.openGallery({ more });
      setItems((await native.galleryPage({ album: 'all', from: 0, count: PAGE })).items);
      setAlbum('all');
      setInfo(r);
    } catch (e) {
      fail(e);
      setInfo({ access: 'none', albums: [] });
    } finally {
      setTimeout(() => (away.on = false), 1500);
    }
  };
  useEffect(() => void load(), []);
  const now = useRef(album);
  now.current = album;
  const show = async (id: string) => {
    setBrowsing(false);
    if (id === album) return;
    setAlbum(id);
    setItems([]);
    const r = await native.galleryPage({ album: id, from: 0, count: PAGE }).catch((e) => { fail(e); return { items: [] }; });
    if (now.current !== id) return;
    page.current?.scrollTo(0, 0);
    setItems(r.items);
  };
  const open = info?.albums.find((a) => a.id === album);
  const next = async () => {
    if (loading.current || !open || items.length >= open.count) return;
    loading.current = true;
    const r = await native.galleryPage({ album, from: items.length, count: PAGE }).catch(() => ({ items: [] }));
    // Another album may have been opened meanwhile.
    if (now.current === album) setItems((l) => [...l, ...r.items]);
    loading.current = false;
  };
  const shots = useMemo(() => items.map((g) => ({ ...g, id: g.uri })), [items]);
  const toggle = (uri: string) => setChosen((c) => (c.includes(uri) ? c.filter((u) => u !== uri) : [...c, uri]));
  const find = async (g: GalleryItem) => {
    const small = await late(native.galleryThumb({ uri: g.uri }), 15_000).then((r) => pathUrl(r.path)).catch(() => '');
    return { full: onPhone ? pathUrl(g.uri) : small, small: !onPhone && g.kind === 'video' ? '' : small };
  };
  useEffect(() => {
    if (!open || !items.length || items.length >= open.count || !end.current) return;
    const o = new IntersectionObserver((x) => x[0].isIntersecting && void next(), { rootMargin: '1200px' });
    o.observe(end.current);
    return () => o.disconnect();
  }, [items, album, info]);
  const days = useMemo(() => {
    const g: { key: string; at: number; items: GalleryItem[] }[] = [];
    for (const i of items) {
      const key = dayKey(i.at);
      if (g[g.length - 1]?.key !== key) g.push({ key, at: i.at, items: [] });
      g[g.length - 1].items.push(i);
    }
    return g;
  }, [items]);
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
      <div className="scroll" ref={page} style={{ paddingBottom: 'calc(var(--bottom) + 100px)' }}>
        {!info && <div className="empty"><Loop size={90} /></div>}
        {info?.access === 'some' && <button className="card row" style={{ width: '100%', padding: 14, marginBottom: 6 }} onClick={() => load(true)}><span className="grow small">{t('Kau benarkan sebahagian gambar sahaja.', 'You\'ve allowed only some photos.')}</span><strong className="small">{t('Pilih lagi', 'Choose more')}</strong></button>}
        {info?.access === 'none' && <div className="empty"><h2>{t('Galeri belum dibenarkan', 'No access to your gallery yet')}</h2><p>{t('Benarkan dalam Tetapan telefon, atau pilih melalui fail.', 'Allow it in your phone\'s Settings, or choose from files.')}</p><button className="btn gold" onClick={files}>{t('Pilih dari fail', 'Choose from files')}</button></div>}
        {info && info.access !== 'none' && !info.albums.length && <div className="empty"><p>{t('Tak ada gambar di sini.', 'No photos here.')}</p></div>}
        {lost > 3 && <button className="card row" style={{ width: '100%', padding: 14 }} onClick={files}><span className="grow small">{t('Sebahagian gambar tak dapat dipaparkan.', 'Some photos can\'t be shown.')}</span><strong className="small">{t('Buka galeri telefon', 'Open phone gallery')}</strong></button>}
        {days.map((d) => (
          <section key={d.key + d.items[0].uri}>
            <div className="row" style={{ padding: '14px 0 8px' }}>
              <h3 className="grow">{DAYS[new Date(d.at).getDay()]}, {longDate(d.at)}</h3>
              <button className="small soft" style={{ padding: 8 }} onClick={() => {
                const uris = d.items.map((i) => i.uri);
                const all = uris.every((u) => chosen.includes(u));
                setChosen(all ? chosen.filter((u) => !uris.includes(u)) : [...new Set([...chosen, ...uris])]);
              }}>{d.items.every((i) => chosen.includes(i.uri)) ? t('Nyahpilih', 'Deselect') : t('Pilih semua', 'Select all')}</button>
            </div>
            <div className="grid">{d.items.map((g) => <Tile key={g.uri} g={g} lost={() => setLost((x) => x + 1)} n={chosen.indexOf(g.uri) + 1} pick={() => toggle(g.uri)} look={() => setBig(items.indexOf(g))} />)}</div>
          </section>
        ))}
        <div ref={end} />
      </div>
      </div>
      {chosen.length > 0 && !browsing && (
        <motion.button className="btn gold" initial={{ y: 80 }} animate={{ y: 0 }} onClick={() => finish(chosen)} style={{ position: 'absolute', left: 18, right: 18, bottom: 'calc(var(--bottom) + 18px)', minHeight: 56, borderRadius: 28, boxShadow: '0 8px 24px #0007' }}><Check size={20} /> {t('Masukkan', 'Add')} {chosen.length}</motion.button>
      )}
      <AnimatePresence>
        {big != null && (
          <Viewer
            all={shots} first={big} total={open?.count} find={find} close={() => setBig(undefined)}
            play={(g) => void outside(() => native.playVideo({ uri: g.uri }))} seen={(at) => { if (at > items.length - 8) void next(); }}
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
