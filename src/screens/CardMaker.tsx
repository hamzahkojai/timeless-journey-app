import { ArrowLeft, Download, MessageSquareText, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cardFonts, drawCard, loadPhoto, HEIGHTS, WIDTH, type CardSize, type CardStyle } from '../lib/card';
import { native, src } from '../lib/native';
import { outside } from '../lib/start';
import { close, fail, titleOf, toast, useApp, visuals } from '../lib/store';
import type { Media } from '../lib/types';
import { Sheet } from '../ui/kit';
import { Pic } from '../ui/pieces';

const STYLES: [CardStyle, string][] = [['photo', 'Gambar'], ['polaroid', 'Polaroid'], ['paper', 'Muka buku'], ['collage', 'Kolaj'], ['words', 'Kata-kata']];
const SIZES: [CardSize, string][] = [['post', 'Post'], ['story', 'Story'], ['square', 'Petak']];
const MOST = 4;

export function CardMaker({ id }: { id: string }) {
  const e = useApp((s) => s.entries[id]);
  const pics = e ? visuals(e) : [];
  const [style, setStyle] = useState<CardStyle>(pics.length ? 'photo' : 'words');
  const [size, setSize] = useState<CardSize>('post');
  const [chosen, setChosen] = useState<string[]>(pics.slice(0, 1).map((m) => m.id));
  const [title, setTitle] = useState((e && titleOf(e)) ?? '');
  const [text, setText] = useState(e?.text.trim() ?? '');
  // Where it happened is private until the writer says otherwise.
  const [on, setOn] = useState({ title: true, text: true, date: true, place: false, song: false });
  const [focus, setFocus] = useState({ x: 0.5, y: 0.4 });
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({});
  const [ready, setReady] = useState(false);
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; from: { x: number; y: number } }>(undefined);

  useEffect(() => { void cardFonts().then(() => setReady(true)); }, []);
  useEffect(() => {
    let here = true;
    for (const m of pics) {
      if (!chosen.includes(m.id) || images[m.id]) continue;
      void loadPhoto(m.kind === 'video' ? src.thumb(m) : src.full(m)).then((img) => {
        if (!here) return;
        if (img) setImages((x) => ({ ...x, [m.id]: img }));
        else {
          fail('Gambar ni tak dapat dibuka.');
          setChosen((c) => c.filter((x) => x !== m.id));
        }
      });
    }
    return () => { here = false; };
  }, [chosen]);

  const photos = chosen.map((c) => images[c]).filter(Boolean);
  const waiting = !ready || photos.length < chosen.length;
  useEffect(() => {
    if (!e || waiting || !canvas.current) return;
    const f = requestAnimationFrame(() => canvas.current && drawCard(canvas.current, {
      style, size, photos, focus, time: e.at,
      title: on.title ? title : '', text: on.text ? text : '', at: on.date ? e.at : undefined,
      place: on.place ? (e.place?.name || e.place?.address)?.split(',')[0] : undefined, song: on.song ? e.songs[0]?.title : undefined,
    }));
    return () => cancelAnimationFrame(f);
  }, [e, style, size, chosen, images, focus, title, text, on, ready]);
  if (!e) return null;

  const pickStyle = (s: CardStyle) => {
    setStyle(s);
    if (s === 'collage') setChosen((c) => [...c, ...pics.map((m) => m.id).filter((x) => !c.includes(x))].slice(0, MOST));
    else setChosen((c) => (c.length ? c.slice(0, 1) : pics.slice(0, 1).map((m) => m.id)));
  };
  const pickPhoto = (m: Media) => {
    if (style !== 'collage') { setFocus({ x: 0.5, y: 0.4 }); setChosen(style === 'words' && chosen[0] === m.id ? [] : [m.id]); return; }
    if (chosen.includes(m.id)) { if (chosen.length > 1) setChosen(chosen.filter((c) => c !== m.id)); } else if (chosen.length < MOST) setChosen([...chosen, m.id]);
    else toast(`Kolaj muat ${MOST} gambar je. Tekan satu yang dah dipilih untuk buang dulu.`);
  };
  const send = async (to: 'share' | 'gallery') => {
    if (busy || waiting) return;
    setBusy(true);
    try {
      const jpeg = canvas.current!.toDataURL('image/jpeg', 0.94);
      const data = jpeg.slice(jpeg.indexOf(',') + 1);
      if (to === 'share') await outside(() => native.sendCard({ data, to }));
      else { await native.sendCard({ data, to }); toast('Kad dah ada dalam galeri.'); }
    } catch (x) {
      fail(x);
    } finally {
      setBusy(false);
    }
  };
  const flip = (k: keyof typeof on) => setOn((x) => ({ ...x, [k]: !x[k] }));
  const chip = (k: keyof typeof on, name: string) => <button className={'chip' + (on[k] ? ' on' : '')} aria-pressed={on[k]} onClick={() => flip(k)}>{name}</button>;
  // These two show the title, and the story only when the title is off.
  const oneLine = (style === 'polaroid' || style === 'collage') && on.title && !!title;
  const movable = photos.length > 0 && style !== 'words';

  return (
    <div className="screen">
      <div className="bar">
        <button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button>
        <h2 className="grow">Buat kad</h2>
        <div className="sizes" role="group" aria-label="Saiz kad">{SIZES.map(([s, name]) => <button key={s} className={size === s ? 'on' : ''} aria-pressed={size === s} onClick={() => setSize(s)}>{name}</button>)}</div>
      </div>
      <div className="cardstage">
        <canvas
          ref={canvas} role="img" aria-label="Rupa kad" style={{ aspectRatio: `${WIDTH} / ${HEIGHTS[size]}`, touchAction: movable ? 'none' : undefined, opacity: waiting ? 0.4 : 1 }}
          onPointerDown={(x) => { if (movable) { x.currentTarget.setPointerCapture(x.pointerId); drag.current = { x: x.clientX, y: x.clientY, from: focus }; } }}
          onPointerMove={(x) => {
            const d = drag.current;
            if (!d) return;
            const box = x.currentTarget.getBoundingClientRect();
            const to = (from: number, by: number) => Math.min(1, Math.max(0, from - by));
            setFocus({ x: to(d.from.x, ((x.clientX - d.x) / box.width) * 1.6), y: to(d.from.y, ((x.clientY - d.y) / box.height) * 1.6) });
          }}
          onPointerUp={() => { drag.current = undefined; }} onPointerCancel={() => { drag.current = undefined; }}
        />
      </div>
      <div className="cardtools">
        {movable && <p className="small soft" style={{ textAlign: 'center' }}>Tarik gambar untuk ubah bahagian yang nampak</p>}
        <div className="hscroll">{STYLES.filter(([s]) => pics.length || s === 'paper' || s === 'words').map(([s, name]) => <button key={s} className={'chip' + (style === s ? ' on' : '')} aria-pressed={style === s} onClick={() => pickStyle(s)}>{name}</button>)}</div>
        {(pics.length > 1 || (pics.length === 1 && style === 'words')) && (
          <div className="hscroll shots">{pics.map((m) => { const n = chosen.indexOf(m.id); return <span key={m.id} className={n >= 0 ? 'on' : ''}><Pic m={m} onClick={() => pickPhoto(m)} />{n >= 0 && style === 'collage' && <b>{n + 1}</b>}</span>; })}</div>
        )}
        <div className="hscroll">
          <button className="chip" onClick={() => setWriting(true)}><MessageSquareText size={16} /> Ubah tulisan</button>
          {title && chip('title', 'Tajuk')}{text && !oneLine && chip('text', 'Cerita')}{chip('date', 'Tarikh')}{(e.place?.name || e.place?.address) && chip('place', 'Tempat')}{e.songs.length > 0 && chip('song', 'Lagu')}
        </div>
        <div className="row" style={{ gap: 10, padding: '0 18px' }}>
          <button className="btn gold grow" style={{ minHeight: 54, borderRadius: 27 }} disabled={busy || waiting} onClick={() => void send('share')}><Share2 size={19} /> Kongsi</button>
          <button className="btn" style={{ minHeight: 54, borderRadius: 27 }} disabled={busy || waiting} onClick={() => void send('gallery')}><Download size={19} /> Simpan</button>
        </div>
      </div>
      <Sheet open={writing} close={() => setWriting(false)} title="Tulisan atas kad">
        <div style={{ display: 'grid', gap: 12 }}>
          <input className="field" value={title} placeholder="Tajuk" aria-label="Tajuk kad" onChange={(x) => setTitle(x.target.value)} />
          <textarea className="field" rows={5} value={text} placeholder="Cerita" aria-label="Cerita kad" onChange={(x) => setText(x.target.value)} style={{ resize: 'none' }} />
          <p className="small soft">Entri asal tak berubah.</p>
          <button className="btn gold wide" onClick={() => setWriting(false)}>Siap</button>
        </div>
      </Sheet>
    </div>
  );
}
