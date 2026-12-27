import { App as Phone } from '@capacitor/app';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { BookMarked, CalendarDays, FolderHeart, Camera, Images, Map as MapIcon, Mic, PenLine, Video } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { closedBox } from './lib/bend';
import { arrive, flight, takeOff, within } from './lib/flight';
import { unstrap } from './lib/strap';
import { screensChanged, unfolding } from './lib/unfold';
import openingWide from './assets/opening-wide.mp4';
import openingFilm from './assets/opening.mp4';
import { lang, t, type Lang } from './lib/lang';
import { changeLang, LANGS, relanged } from './lib/relang';
import { dress } from './lib/look';
import { dressEntries } from './lib/vault';
import { native, onPhone } from './lib/native';
import { away, begin, openSnap, openWith, runLaunch, useGallery, type Way } from './lib/start';
import { applyReminder, back, dropFiles, fail, filesOf, load, open, saveDraft, saveSettings, toast, useApp, type Screen, type Tab } from './lib/store';
import type { Book } from './lib/types';
import { tidy } from './lib/when';
import { checkBackup } from './lib/auto';
import { tellPhone } from './lib/letters';
import { feedWidget } from './lib/widget';
import { BookView } from './screens/BookView';
import { CalendarView } from './screens/CalendarView';
import { CardMaker } from './screens/CardMaker';
import { LetterView } from './screens/LetterView';
import { Letters, LetterWriter } from './screens/Letters';
import { PrintBook } from './screens/PrintBook';
import { Recap } from './screens/Recap';
import { CoverEditor } from './screens/CoverEditor';
import { Editor } from './screens/Editor';
import { Firsts } from './screens/Firsts';
import { EntryView } from './screens/EntryView';
import { Gallery } from './screens/Gallery';
import { Lock } from './screens/Lock';
import { Look } from './screens/Look';
import { MapView } from './screens/MapView';
import { MediaView } from './screens/MediaView';
import { Prompts } from './screens/Prompts';
import { SettingsView, Trash } from './screens/SettingsView';
import { Shelf } from './screens/Shelf';
import { SongShelf } from './screens/SongShelf';
import { Story } from './screens/Story';
import { ThenStory, ThrowbackView } from './screens/Throwback';
import { FolderView, Vault } from './screens/Vault';
import { ask, Overlays, Sheet } from './ui/kit';
import { Cover } from './ui/pieces';

/** Where the finger last landed, so a page can grow out of the card that was tapped. */
let tapped = '';
addEventListener('pointerdown', (e) => {
  const r = (e.target as Element).closest?.('.entry, .leaf, .entryrow, .entrytiles > *, .pic, .day, .pin, .card')?.getBoundingClientRect();
  tapped = r ? `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 20px)` : '';
}, true);
const full = 'inset(0px 0px 0px 0px round 0px)';
const enter = (s: Screen) =>
  s.name === 'editor' ? { y: '100%' } : (s.name === 'entry' || s.name === 'then') && tapped ? { clipPath: tapped, opacity: 0.4, scale: 0.96 } : s.name === 'story' ? { clipPath: `circle(0% at 88% 6%)` } : { x: '100%' };

const ease = [0.2, 0.8, 0.2, 1] as const;
/** A folder's page fades early but is taken away only once its pictures are back in the folder, since that costs a moment. */
const GONE = { opacity: [1, 0, 0], transition: { duration: 0.85, times: [0, 0.34, 1], ease: 'easeOut' as const } };
const TABS: [Tab, string, typeof Images][] = [['shelf', t('Rak', 'Shelf'), BookMarked], ['calendar', t('Kalendar', 'Calendar'), CalendarDays], ['media', 'Media', Images], ['map', t('Peta', 'Map'), MapIcon]];
const WAYS: [Way, string, string, typeof Images, string][] = [
  ['write', t('Tulis', 'Write'), t('Mula dengan muka surat kosong', 'Start with a blank page'), PenLine, '#f2c979'], ['gallery', t('Dari galeri', 'From gallery'), t('Tarikh dan lokasi ikut gambar', 'Date and place come from the photo'), Images, '#8fb8ea'],
  ['image', t('Ambil gambar', 'Take a photo'), t('Buka kamera telefon', 'Open the phone\'s camera'), Camera, '#9fd0a5'], ['video', t('Rakam video', 'Record a video'), t('Panjang mana pun', 'As long as you like'), Video, '#ef9d83'], ['voice', t('Rakam suara', 'Record your voice'), t('Cakap, tak payah taip', 'Talk instead of typing'), Mic, '#c3a7e8'],
];

/** An empty picture, so that the phone never puts its own play button where a film is about to start. */
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** The 3D journal opens once, when the app is started from its icon. A tap, or anything that goes wrong, moves on. */
function Splash({ ready, gone }: { ready: boolean; gone: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  // The same film with room on both sides, for a screen that lies on its side.
  const [source] = useState(innerWidth > innerHeight ? openingWide : openingFilm);
  const [film, setFilm] = useState(false);
  const [over, setOver] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    native.freshStart().then(({ fresh }) => (fresh && !still ? setFilm(true) : setOver(true)), () => setOver(true));
  }, []);
  useEffect(() => {
    if (!film) return;
    // A phone that can't play it, or stops halfway, must not keep the journal shut.
    let last = -1;
    const watch = setInterval(() => {
      const at = video.current?.currentTime ?? last;
      if (at === last && !document.hidden) setOver(true);
      last = at;
    }, 2000);
    video.current?.play().catch(() => setOver(true));
    return () => clearInterval(watch);
  }, [film]);
  useEffect(() => { if (ready && over) gone(); }, [ready, over]);
  return (
    <motion.div className="splash" onClick={() => setOver(true)} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
      {film && (
        <>
          <motion.video ref={video} src={source} muted playsInline preload="auto" poster={NOTHING} style={{ opacity: shown ? 1 : 0 }} onPlaying={() => setShown(true)} onEnded={() => setOver(true)} onError={() => setOver(true)} exit={{ scale: 1.25 }} transition={{ duration: 0.45, ease: 'easeIn' }} />
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1, duration: 0.4 }}>{t('Tekan untuk langkau', 'Tap to skip')}</motion.span>
        </>
      )}
    </motion.div>
  );
}

/** Drawn again only for its own reasons: opening or closing one screen leaves the others alone, so the movement isn't held up. */
const Render = memo(({ s }: { s: Screen }) => {
  switch (s.name) {
    case 'book': return <BookView bookId={s.bookId} />;
    case 'entry': return <EntryView id={s.id} list={s.list} />;
    case 'editor': return <Editor entry={s.entry} isNew={s.isNew} start={s.start} />;
    case 'cover': return <CoverEditor bookId={s.bookId} />;
    case 'prompts': return <Prompts pack={s.pack} />;
    case 'look': return <Look />;
    case 'firsts': return <Firsts />;
    case 'songs': return <SongShelf />;
    case 'card': return <CardMaker id={s.id} />;
    case 'letters': return <Letters />;
    case 'letter': return <LetterView id={s.id} />;
    case 'write': return <LetterWriter id={s.id} />;
    case 'print': return <PrintBook bookId={s.bookId} />;
    case 'recap': return <Recap month={s.month} />;
    case 'vault': return <Vault add={s.add} />;
    case 'folder': return <FolderView id={s.id} />;
    case 'settings': return <SettingsView />;
    case 'trash': return <Trash />;
    case 'throwback': return <ThrowbackView />;
    case 'then': return <ThenStory years={s.years} year={s.year} />;
    case 'story': return <Story ids={s.ids} title={s.title} />;
  }
});
const [Home, Calendar, Medias, Places] = [memo(Shelf), memo(CalendarView), memo(MediaView), memo(MapView)];

/** The book leaves the shelf and flies to where its 3D twin lies, which then opens. Only transforms move, so it stays smooth while the pages are drawn. */
function Opening({ book, from, done }: { book: Book; from: DOMRect; done: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const [to, setTo] = useState<{ x: number; y: number; w: number; h: number; twin: boolean }>();
  useLayoutEffect(() => {
    const el = document.querySelector('.binder canvas'), r = el?.getBoundingClientRect();
    if (r?.width) { const b = closedBox(r.width, r.height); setTo({ ...b, x: r.left + b.x, y: r.top + b.y, twin: true }); }
    // A book that opens as a list, or is still empty, has no twin: it comes to the middle and opens there.
    else { const w = Math.min(innerWidth * 0.62, innerHeight * 0.45), h = (w * from.height) / from.width; setTo({ x: (innerWidth - w) / 2, y: (innerHeight - h) / 2, w, h, twin: false }); }
  }, []);
  useLayoutEffect(() => {
    const el = box.current, f = flight();
    if (!to || !el) return;
    const sx = from.width / to.w, sy = from.height / to.h, dx = from.left - to.x, dy = from.top - to.y;
    const fly = el.animate([
      { transform: `perspective(1200px) translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy}) rotateY(-14deg)`, easing: 'cubic-bezier(.3, 0, .5, 1)' },
      { transform: `perspective(1200px) translate3d(${dx * 0.86}px, ${dy * 0.86 - 26}px, 0) scale(${sx * 0.86 + 0.14}, ${sy * 0.86 + 0.14}) rotateY(-24deg)`, offset: 0.28, easing: 'cubic-bezier(.4, 0, .15, 1)' },
      { transform: 'perspective(1200px) translate3d(0, 0, 0) scale(1, 1) rotateY(0deg)' },
    ], { duration: 680, fill: 'both' });
    shelf.current?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0, offset: 0.7 }, { opacity: 0 }], { duration: 680, fill: 'both' });
    veil.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'both' });
    let off = false;
    void (async () => {
      await fly.finished.catch(() => {});
      f?.land();
      if (to.twin && f) await within(f.shown, 2600);
      if (off) return;
      // Nothing else is drawn now, so the elastic moves smoothly.
      const strap = unstrap(el.querySelector(':scope > .strap'));
      await strap;
      f?.loosen();
      if (off) return;
      if (!to.twin) {
        // The cover swings open here, since no 3D book does it, and the list comes through.
        const swing = [...el.querySelectorAll(':scope > .cover, :scope > .coils')].map((x) => x.animate([{ transform: 'perspective(1500px) rotateY(0deg)' }, { transform: 'perspective(1500px) rotateY(-104deg)' }], { duration: 560, fill: 'both', easing: 'cubic-bezier(.45, 0, .4, 1)' }));
        veil.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 320, fill: 'both', easing: 'ease-in-out' });
        el.animate([{ scale: 1 }, { scale: 1.12 }], { duration: 740, fill: 'both', easing: 'ease-in' });
        await within(swing[0]?.finished.catch(() => {}) ?? Promise.resolve(), 420);
        if (off) return;
      }
      await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: to.twin ? 150 : 320, fill: 'both', easing: 'ease-out' }).finished.catch(() => {});
      if (!off) done();
    })();
    return () => { off = true; };
  }, [to]);
  if (!to) return null;
  return (
    <>
    {!to.twin && <div ref={veil} className="veil" />}
    <div ref={box} className="flying" style={{ left: to.x, top: to.y, width: to.w, height: to.h }}>
      {!to.twin && <div className="sheetunder" />}
      <Cover book={book} loose />
      <div ref={shelf} style={{ position: 'absolute', left: 0, top: 0, width: from.width, height: from.height, borderRadius: 'inherit', transformOrigin: '0 0', transform: `scale(${to.w / from.width}, ${to.h / from.height})` }}><Cover book={book} /></div>
    </div>
    </>
  );
}

export function App() {
  const { ready, tab, stack, settings } = useApp();
  const gallery = useGallery((s) => s.job);
  const [splash, setSplash] = useState(!relanged);
  const [locked, setLocked] = useState(false);
  const [menu, setMenu] = useState(false);
  const [opening, setOpening] = useState<{ book: Book; from: DOMRect; back: () => void }>();
  const [broken, setBroken] = useState('');
  const hidden = useRef(0);

  const wake = async () => {
    if (await openSnap()) return void (await native.takeLaunch());
    // A photo taken just before Android closed the app comes first, then an unfinished entry.
    const { media } = await native.recoverCapture().catch(() => ({ media: undefined }));
    const draft = useApp.getState().draft;
    const found = media && tidy(media);
    if (draft) {
      const how = found ? 'go' : await ask({ title: t('Sambung menulis?', 'Keep writing?'), text: t('Ada entri yang belum siap dari tadi.', 'You have an unfinished entry.'), options: [{ id: 'go', label: t('Sambung', 'Continue'), strong: true }, { id: 'drop', label: t('Buang draf', 'Discard draft') }] });
      if (how === 'go') open({ name: 'editor', entry: found ? { ...draft.entry, media: [...draft.entry.media, found] } : draft.entry, isNew: draft.isNew });
      if (how === 'drop') {
        await saveDraft(undefined);
        await dropFiles(filesOf(draft.entry));
      }
    } else if (found) await openWith([found]);
    await runLaunch();
  };

  useEffect(() => {
    load().then(() => setLocked(!relanged && !!useApp.getState().settings.pin)).catch((e) => setBroken(String(e?.message ?? e)));
    feedWidget();
    const subs = [
      native.addListener('progress', (p) => useApp.setState((s) => {
        if (!s.busy) return {};
        const text = p.task === 'export' ? t('Menyimpan backup', 'Saving backup') : p.task === 'verify' ? t('Menyemak backup', 'Checking backup') : s.busy.text;
        return { busy: { text, done: p.done, total: p.task === 'export' || p.task === 'import' ? p.total : 0 } };
      })),
    ];
    if (onPhone) {
      subs.push(Phone.addListener('backButton', () => { if (!back()) void Phone.minimizeApp(); }));
      subs.push(Phone.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) hidden.current = Date.now();
        else if (useApp.getState().settings.pin && !away.on && Date.now() - hidden.current > 20_000) setLocked(true);
      }));
    } else addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });
    return () => subs.forEach((s) => void s.then((x) => x.remove()));
  }, []);

  const entries = useApp((s) => s.entries);
  const items = useApp((s) => s.items);
  useEffect(() => {
    if (!ready || locked || splash) return;
    const wait = setTimeout(() => void dressEntries().catch(() => {}), 2500);
    return () => clearTimeout(wait);
  }, [entries, items, ready, locked, splash]);

  const started = useRef(false);
  useEffect(() => {
    if (splash || locked || !ready || started.current) return;
    started.current = true;
    if (settings.seen !== __VERSION__) {
      if (Object.keys(useApp.getState().entries).length) toast(t(`Versi ${__VERSION__} dah dipasang.`, `Version ${__VERSION__} is installed.`));
      void saveSettings({ seen: __VERSION__ }).catch(fail);
      // The reminder keeps its own copy of the questions.
      if (settings.reminder.on) void applyReminder(settings.reminder).catch(fail);
    }
    void tellPhone().catch(() => {});
    void checkBackup().catch(() => {});
    const start = async () => {
      if (relanged === 'settings') return open({ name: 'settings' });
      // The first time ever, before anything is written.
      if (!settings.seen && !Object.keys(useApp.getState().entries).length) {
        const to = await ask({ title: 'Language / Bahasa', text: t('Boleh ditukar bila-bila masa dalam Tetapan.', 'You can change it any time in Settings.'), options: LANGS.map(([id, label]) => ({ id, label, strong: id === lang() })) });
        if (to && to !== lang()) return changeLang(to as Lang, 'start');
      }
      await wake();
    };
    void start().catch(fail).then(() => native.addListener('launch', () => void runLaunch().catch(fail)));
  }, [splash, locked, ready]);

  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const set = () => {
      const theme = settings.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : settings.theme;
      void dress(settings, theme === 'dark');
      if (onPhone) void SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
    };
    set();
    dark.addEventListener('change', set);
    return () => dark.removeEventListener('change', set);
  }, [settings.theme, settings.font, settings.palette, settings.wall]);

  const before = useRef(stack);
  useLayoutEffect(() => {
    screensChanged(before.current, stack);
    before.current = stack;
  }, [stack]);

  const openBook = (book: Book, el: HTMLElement) => {
    if (opening) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return open({ name: 'book', bookId: book.id });
    takeOff();
    const r = el.getBoundingClientRect();
    // The book is no longer on the shelf while it flies.
    el.style.visibility = 'hidden';
    setOpening({ book, from: new DOMRect(r.left, r.top + (r.height - el.offsetHeight) / 2, el.offsetWidth, el.offsetHeight), back: () => { el.style.visibility = ''; } });
    open({ name: 'book', bookId: book.id });
  };

  const latest = useRef(openBook);
  latest.current = openBook;
  const [toBook] = useState(() => (book: Book, el: HTMLElement) => latest.current(book, el));

  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        {ready && (
          <>
            <AnimatePresence initial={false}>
              <motion.div key={tab} style={{ position: 'absolute', inset: 0 }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.24, ease }}>
                {tab === 'shelf' && <Home openBook={toBook} />}
                {tab === 'calendar' && <Calendar />}
                {tab === 'media' && <Medias />}
                {tab === 'map' && <Places />}
              </motion.div>
            </AnimatePresence>
            <nav className="tabs">
              {TABS.map(([id, name, Icon], i) => (
                <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} style={{ gridColumn: i < 2 ? i + 1 : i + 2, gridRow: 1 }} onClick={() => useApp.setState({ tab: id })}>
                  <motion.span animate={{ y: tab === id ? -2 : 0, scale: tab === id ? 1.1 : 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}><Icon size={23} /></motion.span>{name}
                </button>
              ))}
              <motion.button className="pen" style={{ gridColumn: 3, gridRow: 1 }} whileTap={{ scale: 0.88, rotate: -14 }} onClick={() => setMenu(true)} aria-label={t('Entri baru', 'New entry')}><PenLine size={27} /></motion.button>
            </nav>
            <AnimatePresence>
              {stack.map((s) => (
                <motion.div
                  key={s.key} style={{ position: 'absolute', inset: 0, zIndex: 2 }}
                  initial={(s.name === 'book' && opening) || (s.name === 'folder' && unfolding(s.id)) ? { opacity: 0 } : enter(s)} animate={{ x: 0, y: 0, opacity: 1, scale: 1, ...(s.name === 'story' ? { clipPath: 'circle(150% at 88% 6%)' } : s.name === 'entry' || s.name === 'then' ? { clipPath: full, transitionEnd: { clipPath: 'none' } } : {}) }}
                  exit={s.name === 'editor' ? { y: '100%' } : s.name === 'folder' ? GONE : s.name === 'story' || s.name === 'entry' || s.name === 'then' ? { opacity: 0, scale: 0.94 } : { x: '100%' }} transition={{ duration: 0.34, ease }}
                ><Render s={s} /></motion.div>
              ))}
            </AnimatePresence>
            {opening && <Opening {...opening} done={() => { arrive(); opening.back(); setOpening(undefined); }} />}
            <Sheet open={menu} close={() => setMenu(false)} title={t('Simpan detik ini', 'Capture this moment')}>
              {WAYS.map(([id, name, about, Icon, color], i) => (
                <motion.button key={id} className="option" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }} onClick={() => { setMenu(false); begin(id).catch(fail); }}>
                  <span className="icon" style={{ background: color, color: '#1a2434' }}><Icon size={21} /></span><span><strong>{name}</strong><br /><span className="small soft">{about}</span></span>
                </motion.button>
              ))}
              <motion.button className="option" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * WAYS.length }} onClick={() => { setMenu(false); open({ name: 'vault', add: true }); }}>
                <span className="icon" style={{ background: '#e8c08e', color: '#1a2434' }}><FolderHeart size={21} /></span><span><strong>{t('Simpan link, gambar atau nota', 'Save a link, photo or note')}</strong><br /><span className="small soft">{t('Masuk folder sendiri, bukan entri', 'Goes into its own folder, not an entry')}</span></span>
              </motion.button>
            </Sheet>
            <AnimatePresence>{gallery && <Gallery done={gallery.done} />}</AnimatePresence>
          </>
        )}
        <Overlays />
        <AnimatePresence>{locked && settings.pin && <Lock pin={settings.pin} open={() => setLocked(false)} />}</AnimatePresence>
        <AnimatePresence>{splash && !broken && <Splash ready={ready} gone={() => setSplash(false)} />}</AnimatePresence>
        {broken && <div className="empty" style={{ paddingTop: 140 }}><h2>{t('Jurnal tak dapat dibuka', 'The journal couldn\'t be opened')}</h2><p>{broken}</p><button className="btn gold" onClick={() => location.reload()}>{t('Cuba lagi', 'Try again')}</button></div>}
      </div>
    </MotionConfig>
  );
}
