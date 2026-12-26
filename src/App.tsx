import { App as Phone } from '@capacitor/app';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { BookMarked, CalendarDays, FolderHeart, Camera, Images, Map as MapIcon, Mic, PenLine, Video } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { dress } from './lib/look';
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
  s.name === 'editor' ? { y: '100%' } : s.name === 'entry' && tapped ? { clipPath: tapped, opacity: 0.4, scale: 0.96 } : s.name === 'story' ? { clipPath: `circle(0% at 88% 6%)` } : { x: '100%' };

const ease = [0.2, 0.8, 0.2, 1] as const;
const TABS: [Tab, string, typeof Images][] = [['shelf', 'Rak', BookMarked], ['calendar', 'Kalendar', CalendarDays], ['media', 'Media', Images], ['map', 'Peta', MapIcon]];
const WAYS: [Way, string, string, typeof Images, string][] = [
  ['write', 'Tulis', 'Mula dengan muka surat kosong', PenLine, '#f2c979'], ['gallery', 'Dari galeri', 'Tarikh dan lokasi ikut gambar', Images, '#8fb8ea'],
  ['image', 'Ambil gambar', 'Buka kamera telefon', Camera, '#9fd0a5'], ['video', 'Rakam video', 'Panjang mana pun', Video, '#ef9d83'], ['voice', 'Rakam suara', 'Cakap, tak payah taip', Mic, '#c3a7e8'],
];

function Splash({ ready, gone }: { ready: boolean; gone: () => void }) {
  const [min, setMin] = useState(false);
  useEffect(() => { const t = setTimeout(() => setMin(true), 1700); return () => clearTimeout(t); }, []);
  useEffect(() => { if (ready && min) gone(); }, [ready, min]);
  return (
    <motion.div className="splash" exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
      <motion.div className="logo" exit={{ scale: 1.5 }} transition={{ duration: 0.45, ease: 'easeIn' }}>
        <motion.div className="art" initial={{ scale: 0.8, opacity: 0, y: 24 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ duration: 0.8, ease }} />
        <motion.div className="glow" initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: [0, 1, 0.35, 0.9], scale: 1 }} transition={{ delay: 0.5, duration: 1.4 }} />
        <motion.div className="word" initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.6, ease }} />
      </motion.div>
    </motion.div>
  );
}

function Render({ s }: { s: Screen }) {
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
    case 'story': return <Story ids={s.ids} title={s.title} />;
  }
}

/** The cover swings open and the pages grow to fill the screen. */
function Opening({ book, from }: { book: Book; from: DOMRect }) {
  const k = Math.max(innerWidth / from.width, innerHeight / from.height) * 1.02;
  return (
    <motion.div
      style={{ position: 'absolute', zIndex: 12, left: from.left, top: from.top, width: from.width, height: from.height, perspective: 1100, pointerEvents: 'none' }}
      animate={{ x: innerWidth / 2 - from.left - from.width / 2, y: innerHeight / 2 - from.top - from.height / 2, scale: [1, 1.25, k] }}
      exit={{ opacity: 0 }} transition={{ duration: 0.62, ease: [0.5, 0, 0.2, 1], times: [0, 0.35, 1] }}
    >
      <div style={{ position: 'absolute', inset: 0, background: 'var(--bg)', borderRadius: 4 }}>
        <motion.div style={{ position: 'absolute', inset: 0, borderRadius: 4, background: 'linear-gradient(90deg, #d9c8a6, #f8efdc 14%)' }} animate={{ opacity: [1, 1, 0] }} transition={{ duration: 0.6, times: [0, 0.5, 1] }} />
      </div>
      <motion.div style={{ position: 'absolute', inset: 0, transformOrigin: 'left center', borderRadius: '4px 9px 9px 4px', backfaceVisibility: 'hidden' }} initial={{ rotateY: -14 }} animate={{ rotateY: -100 }} transition={{ duration: 0.55, ease: [0.45, 0.05, 0.55, 0.95] }}>
        <Cover book={book} />
      </motion.div>
    </motion.div>
  );
}

export function App() {
  const { ready, tab, stack, settings } = useApp();
  const gallery = useGallery((s) => s.job);
  const [splash, setSplash] = useState(true);
  const [locked, setLocked] = useState(false);
  const [menu, setMenu] = useState(false);
  const [opening, setOpening] = useState<{ book: Book; from: DOMRect }>();
  const [broken, setBroken] = useState('');
  const hidden = useRef(0);

  const wake = async () => {
    if (await openSnap()) return void (await native.takeLaunch());
    // A photo taken just before Android closed the app comes first, then an unfinished entry.
    const { media } = await native.recoverCapture().catch(() => ({ media: undefined }));
    const draft = useApp.getState().draft;
    const found = media && tidy(media);
    if (draft) {
      const how = found ? 'go' : await ask({ title: 'Sambung menulis?', text: 'Ada entri yang belum siap dari tadi.', options: [{ id: 'go', label: 'Sambung', strong: true }, { id: 'drop', label: 'Buang draf' }] });
      if (how === 'go') open({ name: 'editor', entry: found ? { ...draft.entry, media: [...draft.entry.media, found] } : draft.entry, isNew: draft.isNew });
      if (how === 'drop') {
        await saveDraft(undefined);
        await dropFiles(filesOf(draft.entry));
      }
    } else if (found) await openWith([found]);
    await runLaunch();
  };

  useEffect(() => {
    load().then(() => setLocked(!!useApp.getState().settings.pin)).catch((e) => setBroken(String(e?.message ?? e)));
    feedWidget();
    const subs = [
      native.addListener('progress', (p) => useApp.setState((s) => {
        if (!s.busy) return {};
        const text = p.task === 'export' ? 'Menyimpan backup' : p.task === 'verify' ? 'Menyemak backup' : s.busy.text;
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

  const started = useRef(false);
  useEffect(() => {
    if (splash || locked || !ready || started.current) return;
    started.current = true;
    if (settings.seen !== __VERSION__) {
      if (Object.keys(useApp.getState().entries).length) toast(`Versi ${__VERSION__} dah dipasang.`);
      void saveSettings({ seen: __VERSION__ }).catch(fail);
      // The reminder keeps its own copy of the questions.
      if (settings.reminder.on) void applyReminder(settings.reminder).catch(fail);
    }
    void tellPhone().catch(() => {});
    void checkBackup().catch(() => {});
    void wake().catch(fail).then(() => native.addListener('launch', () => void runLaunch().catch(fail)));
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

  const openBook = (book: Book, from: DOMRect) => {
    if (opening) return;
    setOpening({ book, from });
    setTimeout(() => { open({ name: 'book', bookId: book.id }); setTimeout(() => setOpening(undefined), 60); }, 560);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        {ready && (
          <>
            <AnimatePresence initial={false}>
              <motion.div key={tab} style={{ position: 'absolute', inset: 0 }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.24, ease }}>
                {tab === 'shelf' && <Shelf openBook={openBook} />}
                {tab === 'calendar' && <CalendarView />}
                {tab === 'media' && <MediaView />}
                {tab === 'map' && <MapView />}
              </motion.div>
            </AnimatePresence>
            <nav className="tabs">
              {TABS.map(([id, name, Icon], i) => (
                <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} style={{ gridColumn: i < 2 ? i + 1 : i + 2, gridRow: 1 }} onClick={() => useApp.setState({ tab: id })}>
                  <motion.span animate={{ y: tab === id ? -2 : 0, scale: tab === id ? 1.1 : 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}><Icon size={23} /></motion.span>{name}
                </button>
              ))}
              <motion.button className="pen" style={{ gridColumn: 3, gridRow: 1 }} whileTap={{ scale: 0.88, rotate: -14 }} onClick={() => setMenu(true)} aria-label="Entri baru"><PenLine size={27} /></motion.button>
            </nav>
            <AnimatePresence>
              {stack.map((s) => (
                <motion.div
                  key={s.key} style={{ position: 'absolute', inset: 0, zIndex: 2 }}
                  initial={s.name === 'book' && opening ? false : enter(s)} animate={{ x: 0, y: 0, opacity: 1, scale: 1, ...(s.name === 'story' ? { clipPath: 'circle(150% at 88% 6%)' } : s.name === 'entry' ? { clipPath: full, transitionEnd: { clipPath: 'none' } } : {}) }}
                  exit={s.name === 'editor' ? { y: '100%' } : s.name === 'story' || s.name === 'entry' ? { opacity: 0, scale: 0.94 } : { x: '100%' }} transition={{ duration: 0.34, ease }}
                ><Render s={s} /></motion.div>
              ))}
            </AnimatePresence>
            <AnimatePresence>{opening && <Opening {...opening} />}</AnimatePresence>
            <Sheet open={menu} close={() => setMenu(false)} title="Simpan detik ini">
              {WAYS.map(([id, name, about, Icon, color], i) => (
                <motion.button key={id} className="option" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }} onClick={() => { setMenu(false); begin(id).catch(fail); }}>
                  <span className="icon" style={{ background: color, color: '#1a2434' }}><Icon size={21} /></span><span><strong>{name}</strong><br /><span className="small soft">{about}</span></span>
                </motion.button>
              ))}
              <motion.button className="option" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * WAYS.length }} onClick={() => { setMenu(false); open({ name: 'vault', add: true }); }}>
                <span className="icon" style={{ background: '#e8c08e', color: '#1a2434' }}><FolderHeart size={21} /></span><span><strong>Simpan link, gambar atau nota</strong><br /><span className="small soft">Masuk folder sendiri, bukan entri</span></span>
              </motion.button>
            </Sheet>
            <AnimatePresence>{gallery && <Gallery done={gallery.done} />}</AnimatePresence>
          </>
        )}
        <Overlays />
        <AnimatePresence>{locked && settings.pin && <Lock pin={settings.pin} open={() => setLocked(false)} />}</AnimatePresence>
        <AnimatePresence>{splash && !broken && <Splash ready={ready} gone={() => setSplash(false)} />}</AnimatePresence>
        {broken && <div className="empty" style={{ paddingTop: 140 }}><h2>Jurnal tak dapat dibuka</h2><p>{broken}</p><button className="btn gold" onClick={() => location.reload()}>Cuba lagi</button></div>}
      </div>
    </MotionConfig>
  );
}
