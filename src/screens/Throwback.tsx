import { ArrowLeft, BookOpen, ChevronRight, CloudDownload, Download, EyeOff, ImagePlus, Images, MoreHorizontal, PenLine, Play, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bytes, dayKey, longDate, weekday } from '../lib/dates';
import { amount, t } from '../lib/lang';
import { native } from '../lib/native';
import { close, fail, live, open, saveSettings, useApp } from '../lib/store';
import { addFromGoogle, allowPhotos, download, gather, hide, keep, letGo, lookBack, pageFor, pictureOf, useOld, yearsAgo, type Old, type Year } from '../lib/throwback';
import { ask, Sheet, Switch } from '../ui/kit';
import { Group } from './SettingsParts';

const STAY = 5000;

function Face({ o }: { o: Old }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let off = false;
    pictureOf(o, 540).then((u) => !off && setUrl(u)).catch(() => {});
    return () => { off = true; };
  }, [o.id]);
  return url ? <motion.img src={url} alt="" loading="lazy" decoding="async" initial={{ opacity: 0 }} animate={{ opacity: 1 }} /> : null;
}

/** This day in other years, at the top of the home screen. */
export function Throwbacks() {
  const { day, access, phone, google } = useOld();
  const entries = useApp((s) => s.entries);
  const { throwback, oldOff } = useApp((s) => s.settings);
  const on = throwback !== false;
  const today = dayKey(Date.now());
  useEffect(() => { if (on) void lookBack().catch(() => {}); }, [on, today]);
  // The journal can stay open in the background past midnight, and new photos arrive while it is there.
  useEffect(() => {
    const back = () => { if (on && !document.hidden) void lookBack().catch(() => {}); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [on]);
  const { years, near } = useMemo(() => gather(phone, google, live(entries), oldOff ?? [], Date.now()), [phone, google, entries, oldOff, today]);
  if (!on || !day) return null;
  return (
    <section className="throw">
      <button className="row" onClick={() => open({ name: 'throwback' })}>
        <h2 className="grow">{near ? t('Sekitar hari ni dulu', 'Around this day') : t('Hari ni dulu', 'On this day')}</h2><span className="small soft">Throwback</span><ChevronRight size={20} />
      </button>
      {years.length ? (
        <div className="hscroll strip">
          {years.map((y, i) => (
            <motion.button key={y.ago} className="card then" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.07 * Math.min(i, 6) }} onClick={() => open({ name: 'then', years, year: i })}>
              <Face o={y.items[Math.floor(y.items.length / 2)]} />
              <span><strong>{yearsAgo(y.ago)}</strong><small>{amount(y.items.length, 'gambar', 'photo')}</small></span>
            </motion.button>
          ))}
          {!google.length && <button className="card then more" onClick={() => open({ name: 'throwback' })}><ImagePlus size={26} /><b>Google Photos</b><small>{t('Tambah gambar lama', 'Add old photos')}</small></button>}
        </div>
      ) : access === 'none' ? (
        <button className="card row" onClick={() => void allowPhotos().catch(fail)}><span className="grow"><strong>{t('Tengok balik gambar lama', 'Look back at old photos')}</strong><br /><span className="small soft">{t('Benarkan app tengok gambar dalam phone.', 'Let the app see the photos on your phone.')}</span></span><Images size={22} /></button>
      ) : (
        <button className="card row" onClick={() => open({ name: 'throwback' })}><span className="grow"><strong>{t('Tak ada gambar untuk tarikh ni', 'No photos for this date')}</strong><br /><span className="small soft">{t('Tambah gambar lama dari Google Photos.', 'Add old photos from Google Photos.')}</span></span><ImagePlus size={22} /></button>
      )}
    </section>
  );
}

/** Plays the photos of one year after another. A finger on the screen holds it still. */
export function ThenStory({ years, year, first = 0 }: { years: Year[]; year: number; first?: number }) {
  const [at, setAt] = useState({ y: year, i: first });
  const [shown, setShown] = useState<{ id: string; url: string }>();
  const [held, setHeld] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const away = useRef(false);
  const entries = useApp((s) => s.entries);
  const settled = useApp((s) => s.stack.at(-1)?.name === 'then');
  const o = years[at.y].items[at.i];
  const items = years[at.y].items;
  // It may have been put in the journal just now.
  const saved = useApp((s) => s.toast?.id);
  const entryId = useMemo(() => o.entryId ?? live(entries).find((e) => e.media.some((m) => m.at === o.at))?.id, [o, entries, saved]);
  /** Those of the same day that aren't in the journal yet. */
  const loose = items.filter((x) => !x.entryId && dayKey(x.at) === dayKey(o.at));
  const next = () => {
    if (at.i < items.length - 1) setAt({ y: at.y, i: at.i + 1 });
    else if (at.y < years.length - 1) setAt({ y: at.y + 1, i: 0 });
    else close();
  };
  const back = () => {
    if (at.i) setAt({ y: at.y, i: at.i - 1 });
    else if (at.y) setAt({ y: at.y - 1, i: years[at.y - 1].items.length - 1 });
  };
  useEffect(() => {
    let off = false;
    const show = (url: string) => !off && setShown({ id: o.id, url });
    pictureOf(o, 1440).then(show, () => show(''));
    const after = items[at.i + 1] ?? years[at.y + 1]?.items[0];
    if (after) void pictureOf(after, 1440).then((u) => { new Image().src = u; }).catch(() => {});
    return () => { off = true; };
  }, [o]);
  const ready = shown?.id === o.id;
  const still = held || menu || busy || !settled || !ready;
  useEffect(() => {
    if (still) return;
    const wait = setTimeout(next, STAY);
    return () => clearTimeout(wait);
  }, [o, still]);
  /** The story waits while something is being done, and each thing once. */
  const run = async (job: () => Promise<unknown>) => {
    setMenu(false);
    if (busy) return;
    setBusy(true);
    await job().catch(fail);
    setBusy(false);
  };
  const play = async () => {
    away.current = true;
    setBusy(true);
    await (o.media ? native.playVideo({ file: o.media.file }) : native.playVideo({ uri: o.uri! })).catch(fail);
  };
  useEffect(() => {
    // The phone's own player lies over the app until the video is closed.
    const home = () => { if (!document.hidden && away.current) { away.current = false; setBusy(false); } };
    document.addEventListener('visibilitychange', home);
    return () => document.removeEventListener('visibilitychange', home);
  }, []);
  const down = useRef({ x: 0, y: 0, t: 0 });
  const tapped = (e: React.PointerEvent) => !(e.target as HTMLElement).closest('button, .sheet, .shade');
  return (
    <div
      className="story then-story"
      onPointerDown={(e) => { if (!tapped(e)) return; setHeld(true); down.current = { x: e.clientX, y: e.clientY, t: Date.now() }; }}
      onPointerCancel={() => setHeld(false)}
      onPointerUp={(e) => {
        if (!held) return;
        setHeld(false);
        const { x, y, t } = down.current;
        if (e.clientY - y > 90 && Math.abs(e.clientX - x) < 90) return close();
        const by = e.clientX - x;
        if (Math.abs(by) > 50) return by > 0 ? back() : next();
        // A long press was only to look.
        if (Date.now() - t < 350) { if (e.clientX < innerWidth * 0.3) back(); else next(); }
      }}
    >
      <AnimatePresence>
        {shown && (
          <motion.div key={shown.id} className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
            {shown.url ? <>
              <img className="glow" src={shown.url} alt="" />
              <motion.img className="fill" src={shown.url} alt="" draggable={false} style={{ objectFit: 'contain' }} initial={{ scale: 1 }} animate={{ scale: 1.05 }} transition={{ duration: STAY / 1000 + 1, ease: 'linear' }} />
            </> : <p className="lost">{t('Gambar ni tak dapat dibuka.', 'This photo can\'t be opened.')}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      {o.kind === 'video' && ready && <button className="playit" onClick={() => void play()} aria-label={t('Main video', 'Play video')}><Play size={34} fill="currentColor" /></button>}
      <div className="bars">{items.map((x, k) => <i key={x.id}>{(k < at.i || (k === at.i && ready)) && <b className={k === at.i ? (still ? 'run held' : 'run') : ''} style={k === at.i ? { animationDuration: `${STAY}ms` } : undefined} />}</i>)}</div>
      <div className="top">
        <div className="grow"><h2>{yearsAgo(years[at.y].ago)}</h2><p>{weekday(o.at)}, {longDate(o.at)}</p></div>
        <button className="icon" onClick={() => setMenu(true)} aria-label={t('Pilihan lain', 'More options')}><MoreHorizontal /></button>
        <button className="icon" onClick={close} aria-label={t('Tutup', 'Close')}><X /></button>
      </div>
      <div className="foot">
        {entryId ? (
          <button className="btn" onClick={() => open({ name: 'entry', id: entryId, list: [entryId] })}><BookOpen size={19} /> {t('Buka entri', 'Open entry')}</button>
        ) : <>
          <button className="btn gold" disabled={busy} onClick={() => void run(() => keep([o]))}><ImagePlus size={19} /> {t('Simpan dalam jurnal', 'Save to journal')}</button>
          <button className="btn" disabled={busy} onClick={() => void run(async () => { const entry = await pageFor(o); if (entry) { close(); open({ name: 'editor', entry, isNew: true }); } })}><PenLine size={19} /> {t('Tulis', 'Write')}</button>
        </>}
      </div>
      <Sheet open={menu} close={() => setMenu(false)} title={longDate(o.at)}>
        {o.from === 'google' && <button className="option" onClick={() => void run(() => download(o))}><Download size={20} /> {t('Download ke galeri phone', 'Download to the phone\'s gallery')}</button>}
        {loose.length > 1 && <button className="option" onClick={() => void run(() => keep(loose))}><Images size={20} /> {t(`Simpan semua ${loose.length} dalam satu entri`, `Save all ${loose.length} in one entry`)}</button>}
        <button className="option" onClick={() => void run(async () => { await hide(o); next(); })}><EyeOff size={20} /> {t('Jangan tunjuk gambar ni lagi', 'Don\'t show this photo again')}</button>
      </Sheet>
    </div>
  );
}

/** Where old photos come from, and every small copy that was taken from Google Photos. */
export function ThrowbackView() {
  const { access, google, size } = useOld();
  const { throwback, oldOff } = useApp((s) => s.settings);
  const [help, setHelp] = useState(false);
  const [most, setMost] = useState(120);
  const on = throwback !== false;
  useEffect(() => void lookBack().catch(() => {}), []);
  const all = useMemo(() => google.map((g): Old => ({ ...g, from: 'google' })).sort((a, b) => b.at - a.at), [google]);
  const groups = useMemo(() => {
    const m = new Map<number, Old[]>();
    for (const o of all.slice(0, most)) { const y = new Date(o.at).getFullYear(); m.set(y, [...(m.get(y) ?? []), o]); }
    return [...m];
  }, [all, most]);
  const from = (o: Old) => {
    const i = all.indexOf(o);
    // Each photo has its own year here, since they are not all from the same day.
    const years = new Map<number, Old[]>();
    for (const x of all.slice(i, i + 60)) { const ago = new Date().getFullYear() - new Date(x.at).getFullYear(); years.set(ago, [...(years.get(ago) ?? []), x]); }
    open({ name: 'then', years: [...years].map(([ago, items]) => ({ ago, items })), year: 0 });
  };
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><h2>Throwback</h2></div>
      <div className="scroll">
        <div className="card" style={{ padding: '4px 16px' }}>
          <div className="option"><span className="grow">{t('Tunjuk setiap hari', 'Show every day')}<br /><span className="small soft">{t('Gambar dari tarikh yang sama, tahun-tahun lepas', 'Photos from the same date in past years')}</span></span><Switch label={t('Tunjuk throwback setiap hari', 'Show throwbacks every day')} on={on} set={(v) => void saveSettings({ throwback: v }).catch(fail)} /></div>
          {!!oldOff?.length && <button className="option" onClick={() => void saveSettings({ oldOff: [] }).catch(fail)}><EyeOff size={19} /><span className="grow">{t(`${oldOff.length} gambar disorok`, `${amount(oldOff.length, '', 'photo')} hidden`)}</span><span className="soft">{t('Tunjuk balik', 'Show again')}</span></button>}
        </div>

        <Group title={t('Gambar dalam phone', 'Photos on this phone')}>
          {access === 'all' ? <p className="option small soft">{t('Masuk sendiri setiap hari. Screenshot tak dikira.', 'They come up by themselves every day. Screenshots are left out.')}</p> : (
            <button className="option" onClick={() => void allowPhotos().catch(fail)}><Images size={19} /><span className="grow">{t('Benarkan app tengok gambar', 'Let the app see your photos')}<br /><span className="small soft">{access === 'some' ? t('Sekarang cuma gambar yang kau pilih je.', 'Right now it only sees the ones you chose.') : t('Belum dibenarkan', 'Not allowed yet')}</span></span></button>
          )}
        </Group>

        <Group title="Google Photos">
          <div style={{ padding: '12px 4px 14px', display: 'grid', gap: 12 }}>
            <p className="small soft">{t('Google tak bagi app lain ambil semua gambar sendiri, jadi kau pilih mana yang nak masuk. Sekali pilih sampai 100, dan boleh ulang. App simpan gambar kecil je, dan dia keluar sendiri bila sampai tarikhnya.', 'Google doesn\'t let other apps take all your photos, so you choose which ones come in. Pick up to 100 at a time, as often as you like. The app keeps small copies only, and each comes up by itself on its date.')}</p>
            <button className="btn gold wide" onClick={() => void addFromGoogle().catch(fail)}><CloudDownload size={18} /> {t('Pilih gambar', 'Choose photos')}</button>
            <button className="small soft" style={{ textAlign: 'center', minHeight: 34, textDecoration: 'underline' }} onClick={() => setHelp(true)}>{t('Tak nampak gambar Google Photos?', 'Can\'t see your Google Photos?')}</button>
          </div>
          {all.length > 0 && <button className="option" onClick={async () => { if (await ask({ title: t('Buang semua gambar kecil?', 'Remove all small copies?'), text: t('Gambar dalam Google Photos dan dalam jurnal tak terusik.', 'Your photos in Google Photos and in the journal stay as they are.'), options: [{ id: 'y', label: t('Buang semua', 'Remove all') }] })) letGo(all.map((x) => x.id)).catch(fail); }}><Trash2 size={19} /><span className="grow">{amount(all.length, 'gambar kecil', 'small copy', 'small copies')}, {bytes(size)}</span><span className="soft">{t('Buang', 'Remove')}</span></button>}
        </Group>

        {groups.map(([y, list]) => (
          <section key={y} style={{ paddingTop: 24 }}>
            <h3 style={{ paddingBottom: 10 }}>{y}</h3>
            <div className="thengrid">{list.map((o) => <button key={o.id} className="pic" onClick={() => from(o)} aria-label={longDate(o.at)}><Face o={o} /></button>)}</div>
          </section>
        ))}
        {all.length > most && <button className="btn wide" style={{ marginTop: 18 }} onClick={() => setMost(most + 240)}>{t('Tunjuk lagi', 'Show more')}</button>}
        {all.length > 0 && <p className="small soft" style={{ paddingTop: 20 }}>{t('Gambar kecil ni bukan sebahagian jurnal, jadi dia tak masuk backup. Yang kau simpan dalam jurnal, masuk.', 'These small copies aren\'t part of the journal, so they aren\'t in the backup. The ones you save to the journal are.')}</p>}
      </div>
      <Sheet open={help} close={() => setHelp(false)} title={t('Sambungkan Google Photos', 'Connect Google Photos')}>
        <ol className="steps">
          <li>{t('Buka app Google Photos dan tekan gambar profil kau.', 'Open the Google Photos app and tap your profile picture.')}</li>
          <li>{t('Tekan Photos settings, Apps & devices, lepas tu Google Photos access.', 'Tap Photos settings, Apps & devices, then Google Photos access.')}</li>
          <li>{t('Tekan photo picker dan pilih Allow.', 'Tap photo picker and choose Allow.')}</li>
          <li>{t('Kalau masih tak nampak: Tetapan phone, Apps, Cloud media settings, pilih Google Photos.', 'Still nothing? Go to your phone\'s Settings, Apps, Cloud media settings, and choose Google Photos.')}</li>
        </ol>
        <p className="small soft">{t('Perlu Android 13 ke atas.', 'Needs Android 13 or later.')}</p>
      </Sheet>
    </div>
  );
}
