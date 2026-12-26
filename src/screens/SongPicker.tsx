import { FolderOpen, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { bringIn } from '../lib/add';
import { listen, TOO_LONG } from '../lib/chorus';
import { length } from '../lib/dates';
import { amount, lang, t } from '../lib/lang';
import { native, pathUrl, src, type PhoneSong } from '../lib/native';
import { silence } from '../lib/sound';
import { outside } from '../lib/start';
import { fail, whileBusy } from '../lib/store';
import type { Song } from '../lib/types';
import { Loop, Sheet } from '../ui/kit';
import { PlayButton, SongCard } from '../ui/Song';

export const readSongs = (json: string): Song[] => {
  const r = JSON.parse(json).results;
  if (!Array.isArray(r)) return [];
  return r.filter((x) => x.trackName).map((x) => ({ title: x.trackName, artist: x.artistName, art: x.artworkUrl100?.replace('100x100', '300x300'), preview: x.previewUrl, url: x.trackViewUrl }));
};

const IDEAS = lang() === 'en' ? ['raya songs', 'nasyid', 'acoustic', 'lofi', 'calm piano', '90s love songs', 'happy birthday', 'road trip', 'evening jazz', 'slowed reverb'] : ['lagu raya', 'nasyid', 'akustik melayu', 'lofi', 'piano tenang', 'jiwang 90an', 'happy birthday', 'road trip', 'jazz petang', 'slowed reverb'];

/** Copies a song in and finds where it should start. */
async function bringSong(uri: string, known?: PhoneSong): Promise<Song | undefined> {
  const [m] = await bringIn([uri]);
  if (!m) return undefined;
  const song: Song = { title: known?.title || m.title || m.name?.replace(/\.[^.]+$/, '') || t('Lagu', 'Song'), artist: known?.artist ?? m.artist, media: m };
  if (!m.duration || m.duration > TOO_LONG) return song;
  // Not finding it is no reason to lose the song. It then starts from the beginning.
  const ear = await whileBusy(t('Mencari part best', 'Finding the best part'), () => listen(src.file(m)).catch(() => undefined));
  return ear ? { ...song, start: ear.start } : song;
}

function PhoneRow({ s, pick }: { s: PhoneSong; pick: () => void }) {
  const [art, setArt] = useState('');
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const o = new IntersectionObserver((x) => {
      if (!x[0].isIntersecting) return;
      o.disconnect();
      native.galleryThumb({ uri: s.uri }).then((r) => setArt(pathUrl(r.path))).catch(() => {});
    }, { rootMargin: '200px' });
    o.observe(row.current!);
    return () => o.disconnect();
  }, []);
  // A quick listen skips the intro. The best part itself is looked for once the song is picked.
  return (
    <div ref={row} className="phonesong">
      <button className="row grow" onClick={pick}>
        <span className="cd">{art ? <img src={art} alt="" onError={() => setArt('')} /> : <span className="noart" />}</span>
        <span className="grow"><b className="cut">{s.title}</b><span className="cut small soft">{[s.artist, s.duration ? length(s.duration) : ''].filter(Boolean).join(' · ')}</span></span>
      </button>
      <PlayButton url={pathUrl(s.uri)} start={((s.duration ?? 0) / 1000) * 0.3} />
    </div>
  );
}

/** The songs already on the phone. */
function OnPhone({ q, done }: { q: string; done: (s: Song) => void }) {
  const [r, setR] = useState<{ allowed: boolean; songs: PhoneSong[] }>();
  const [byName, setByName] = useState(false);
  const [shown, setShown] = useState(60);
  const end = useRef<HTMLDivElement>(null);
  const ask = async () => setR((await outside(() => native.phoneSongs({ ask: true }))) ?? { allowed: false, songs: [] });
  useEffect(() => { native.phoneSongs({}).then(setR).catch(fail); }, []);
  const term = q.trim().toLowerCase();
  const list = (r?.songs ?? []).filter((s) => !term || `${s.title} ${s.artist ?? ''} ${s.album ?? ''}`.toLowerCase().includes(term));
  if (byName) list.sort((a, b) => a.title.localeCompare(b.title, 'ms'));
  useEffect(() => setShown(60), [term, byName]);
  useEffect(() => {
    if (!end.current || shown >= list.length) return;
    const o = new IntersectionObserver((x) => x[0].isIntersecting && setShown((n) => n + 60), { rootMargin: '600px' });
    o.observe(end.current);
    return () => o.disconnect();
  }, [shown, list.length]);
  const pick = async (uri: string, known?: PhoneSong) => {
    silence();
    const s = await bringSong(uri, known);
    if (s) done(s);
  };
  const file = async () => {
    const f = await outside(() => native.pickFiles({ type: 'audio' }));
    if (f?.uris[0]) await pick(f.uris[0]);
  };
  return (
    <>
      {!r && <div style={{ display: 'grid', placeItems: 'center', padding: 24 }}><Loop /></div>}
      {r && !r.allowed && <div className="empty" style={{ padding: '20px 10px' }}><p>{t('Benarkan app ni baca lagu dalam telefon, dan semuanya tersenarai di sini.', 'Let the app read the songs on your phone, and they\'ll all be listed here.')}</p><button className="btn gold" onClick={ask}>{t('Tunjuk lagu aku', 'Show my songs')}</button></div>}
      {r?.allowed && !!r.songs.length && <div className="row" style={{ gap: 8 }}><button className={'chip' + (byName ? '' : ' on')} aria-pressed={!byName} onClick={() => setByName(false)}>{t('Terbaru', 'Newest')}</button><button className={'chip' + (byName ? ' on' : '')} aria-pressed={byName} onClick={() => setByName(true)}>A–Z</button><span className="grow" /><span className="small soft">{amount(list.length, 'lagu', 'song')}</span></div>}
      {r?.allowed && !list.length && <p className="soft">{term ? t('Tak ada lagu nama tu dalam telefon. Cuba di Online.', 'No song with that name on your phone. Try Online.') : t('Tak jumpa fail lagu dalam telefon. Lagu yang disimpan di dalam Spotify atau YouTube Music tak boleh dibaca app lain.', 'No song files found on your phone. Songs saved inside Spotify or YouTube Music can\'t be read by other apps.')}</p>}
      <div>{list.slice(0, shown).map((s) => <PhoneRow key={s.uri} s={s} pick={() => pick(s.uri, s)} />)}<div ref={end} /></div>
      {r && <button className="btn wide" onClick={file}><FolderOpen size={18} /> {t('Cari dalam fail', 'Look in files')}</button>}
    </>
  );
}

let lastTab: 'phone' | 'online' = 'phone';

export function SongPicker({ open, close, done }: { open: boolean; close: () => void; done: (s: Song) => void }) {
  const [q, setQ] = useState('');
  const [tab, setTab] = useState(lastTab);
  const turn = (t: typeof tab) => { silence(); lastTab = t; setTab(t); };
  const [state, setState] = useState<{ songs?: Song[]; busy?: boolean; bad?: boolean }>({});
  useEffect(() => { if (!open) { silence(); setQ(''); } }, [open]);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2 || tab !== 'online') return setState({});
    let old = false;
    setState((s) => ({ ...s, busy: true }));
    const t = setTimeout(() => {
      native.searchSongs({ term }).then((r) => !old && setState({ songs: readSongs(r.json) })).catch(() => !old && setState({ bad: true }));
    }, 450);
    return () => { old = true; clearTimeout(t); };
  }, [q, tab]);
  return (
    <Sheet open={open} close={close} title={t('Pilih lagu', 'Choose a song')}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, minHeight: '58vh', alignContent: 'start' }}>
        <label className="field row"><Search size={19} /><input placeholder={t('Tajuk lagu atau penyanyi', 'Song title or artist')} aria-label={t('Cari lagu', 'Search songs')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <div className="twotabs" role="tablist">{([['phone', t('Dalam telefon', 'On this phone')], ['online', 'Online']] as const).map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => turn(id)}>{name}</button>)}</div>
        {tab === 'phone' ? <OnPhone q={q} done={done} /> : <>
        {q.trim().length < 2 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <p className="small soft" style={{ width: '100%', paddingTop: 4 }}>{t('Cuba cari ikut suasana', 'Try searching by mood')}</p>
            {IDEAS.map((x) => <button key={x} className="chip" onClick={() => setQ(x)}>{x}</button>)}
          </div>
        )}
        {state.busy && <div style={{ display: 'grid', placeItems: 'center', padding: 24 }}><Loop /></div>}
        {state.bad && <p className="soft">{t('Carian perlukan internet. Lagu dari telefon masih boleh dipilih.', 'Searching needs internet. You can still choose a song from your phone.')}</p>}
        {!state.busy && state.songs?.length === 0 && <p className="soft">{t('Tak jumpa lagu tu. Cuba ejaan lain.', 'Can\'t find that song. Try another spelling.')}</p>}
        {!state.busy && state.songs?.map((s, i) => <SongCard key={(s.url ?? s.title) + i} still song={{ ...s, url: undefined }} end={<button className="btn gold small" onClick={() => done(s)}>{t('Pilih', 'Choose')}</button>} />)}
        {!!state.songs?.length && <p className="small soft">{t('Pratonton 30 saat dari iTunes.', '30-second previews from iTunes.')}</p>}
        </>}
      </div>
    </Sheet>
  );
}
