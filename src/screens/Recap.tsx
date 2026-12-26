import { ArrowLeft, Check, Clapperboard, Download, Music, Plus, Share2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cardFonts } from '../lib/card';
import { length, monthKey } from '../lib/dates';
import { choose, lengthOf, makeFilm, monthName, MOST, shotsOf } from '../lib/film';
import { native, newId, pathUrl } from '../lib/native';
import { silence } from '../lib/sound';
import { outside } from '../lib/start';
import { close, dropFiles, fail, live, toast, useApp } from '../lib/store';
import type { Song } from '../lib/types';
import { tidy } from '../lib/when';
import { useLayer } from '../ui/kit';
import { Pic } from '../ui/pieces';

/** Makes a video of one month. */
export function Recap({ month }: { month: string }) {
  const entries = useApp((s) => s.entries);
  const shots = useMemo(() => shotsOf(entries, month), []);
  const here = useMemo(() => live(entries).filter((e) => monthKey(e.at) === month), []);
  const [on, setOn] = useState(() => new Set(choose(shots)));
  const songs = useMemo(() => {
    const found = new Map<string, Song>();
    for (const e of [...here, ...live(entries)]) for (const s of e.songs) if (s.media && !found.has(s.media.file)) found.set(s.media.file, s);
    return [...found.values()].slice(0, 12);
  }, []);
  const [mine, setMine] = useState<Song>();
  const [song, setSong] = useState<Song | undefined>(songs[0]);
  const [part, setPart] = useState<number>();
  const [film, setFilm] = useState('');
  const stopped = useRef(false);
  const added = useRef<string[]>([]);
  const chosen = shots.filter((s) => on.has(s.key));
  const working = part != null;

  useEffect(() => {
    const sub = native.addListener('progress', (p) => { if (p.task === 'film') setPart((x) => (x == null ? x : 0.25 + (0.75 * p.done) / 100)); });
    return () => {
      void sub.then((x) => x.remove());
      stopped.current = true;
      void native.cancelFilm();
      // A song that was only for the film isn't part of the journal.
      if (added.current.length) void dropFiles(added.current);
    };
  }, []);
  const cancel = () => { stopped.current = true; setPart(undefined); void native.cancelFilm(); };
  useLayer(cancel, working);
  useLayer(() => setFilm(''), !!film);

  const flip = (key: string) => {
    if (!on.has(key) && on.size >= MOST) return toast(`Paling banyak ${MOST} babak. Buang satu dulu.`);
    setOn((x) => { const n = new Set(x); if (!n.delete(key)) n.add(key); return n; });
  };
  const own = async () => {
    const got = await outside(() => native.pickFiles({ type: 'audio' }));
    if (!got?.uris[0]) return;
    try {
      const m = tidy(await native.importMedia({ uri: got.uris[0], id: newId() }));
      added.current.push(m.file);
      const s: Song = { title: m.title || m.name?.replace(/\.\w+$/, '') || 'Lagu sendiri', artist: m.artist, media: m };
      setMine(s);
      setSong(s);
    } catch (e) {
      fail(e);
    }
  };
  const make = async () => {
    silence();
    stopped.current = false;
    setPart(0);
    try {
      await cardFonts();
      const path = await makeFilm(month, chosen, here, song, setPart, () => stopped.current);
      if (path && !stopped.current) setFilm(path);
    } catch (e) {
      if (!stopped.current) fail(e);
    } finally {
      setPart(undefined);
    }
  };
  const send = async (to: 'share' | 'gallery') => {
    if (to === 'share') return void (await outside(() => native.sendFilm({ path: film, to })));
    await native.sendFilm({ path: film, to }).then(() => toast('Video dah ada dalam galeri.'), fail);
  };

  if (film) return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={() => setFilm('')} aria-label="Kembali"><ArrowLeft /></button><h2 className="grow cut">{monthName(month)}</h2></div>
      <div className="cardstage"><video src={pathUrl(film)} controls autoPlay playsInline /></div>
      <div className="row" style={{ gap: 10, padding: '8px 18px calc(var(--bottom) + 16px)', flex: 'none' }}>
        <button className="btn gold grow" style={{ minHeight: 54, borderRadius: 27 }} onClick={() => void send('share')}><Share2 size={19} /> Kongsi</button>
        <button className="btn" style={{ minHeight: 54, borderRadius: 27 }} onClick={() => void send('gallery')}><Download size={19} /> Simpan</button>
      </div>
    </div>
  );
  const tune = (s: Song) => <button key={s.media!.file} className={'chip' + (song === s ? ' on' : '')} aria-pressed={song === s} onClick={() => setSong(s)}><Music size={15} /><span className="cut" style={{ maxWidth: 170 }}>{s.title}</span></button>;
  return (
    <div className="screen">
      <div className="bar">
        <button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button>
        <div className="grow"><h2 className="cut">Rekap {monthName(month)}</h2><span className="small soft">{chosen.length} babak, {length(lengthOf(chosen))}</span></div>
      </div>
      <div className="scroll" style={{ paddingBottom: 16 }}>
        <h3 style={{ padding: '10px 0' }}>Lagu</h3>
        <div className="hscroll" style={{ margin: '0 -18px', padding: '0 18px' }}>
          {mine && tune(mine)}{songs.map(tune)}
          <button className="chip" onClick={() => void own()}><Plus size={15} /> Dari telefon</button>
          <button className={'chip' + (!song ? ' on' : '')} aria-pressed={!song} onClick={() => setSong(undefined)}><VolumeX size={15} /> Tanpa lagu</button>
        </div>
        <h3 style={{ padding: '20px 0 4px' }}>Babak</h3>
        <p className="small soft" style={{ paddingBottom: 12 }}>Aku dah pilih sikit dari setiap entri. Tekan untuk tambah atau buang.</p>
        <div className="takes">
          {shots.map((s) => {
            const there = on.has(s.key);
            return (
              <div key={s.key} className={there ? 'on' : ''}>
                {s.m ? <Pic m={s.m} onClick={() => flip(s.key)} /> : <button className="said" onClick={() => flip(s.key)}>{s.e.text}</button>}
                {there && <span className="tick on"><Check size={15} strokeWidth={3} /></span>}
              </div>
            );
          })}
        </div>
      </div>
      <div style={{ flex: 'none', padding: '10px 18px calc(var(--bottom) + 16px)' }}>
        {working ? (
          <div className="card" role="status" style={{ padding: '14px 18px', display: 'grid', gap: 10 }}>
            <div className="row"><strong className="grow">Tengah siapkan video… {Math.round(part * 100)}%</strong><button className="small" style={{ color: 'var(--danger)', padding: 6 }} onClick={cancel}>Batal</button></div>
            <div className="meter" style={{ margin: 0 }}><i style={{ width: `${part * 100}%` }} /></div>
            <span className="small soft">Jangan tutup app dulu.</span>
          </div>
        ) : <button className="btn gold wide" style={{ minHeight: 56, borderRadius: 28 }} disabled={!chosen.length} onClick={() => void make()}><Clapperboard size={20} /> Buat video</button>}
      </div>
    </div>
  );
}
