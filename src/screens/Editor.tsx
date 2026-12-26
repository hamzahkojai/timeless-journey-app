import { AudioLines, Award, Camera, CalendarClock, ChevronDown, Hash, Images, Link2, MapPin, Mic, Music, Smile, Sticker, Video, X, BookOpen } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { bringIn, nameOf } from '../lib/add';
import { cleanLink } from '../lib/convert';
import { clock, dayKey, inputValue, longDate, weekday } from '../lib/dates';
import { firstName } from '../lib/firsts';
import { t } from '../lib/lang';
import { native, newId } from '../lib/native';
import { MOODS } from '../lib/prompts';
import { outside, pickFromGallery, shoot, type Way } from '../lib/start';
import { join } from '../lib/talk';
import { close, dropFiles, fail, filesOf, isEmpty, replace, saveDraft, saveEntry, saveSettings, toast, useApp, visuals } from '../lib/store';
import type { Entry, Media, Song, SongLook } from '../lib/types';
import { ask, Sheet, useLayer } from '../ui/kit';
import { Hero, Pic, ShapeBar, VoiceCard } from '../ui/pieces';
import { LookBar, SongCard, StartBar } from '../ui/Song';
import { Stage } from '../ui/Stage';
import { Viewer } from '../ui/Viewer';
import { FirstSheet } from './Firsts';
import { SongPicker } from './SongPicker';
import { Unveil } from './SongShelf';
import { StickerPicker, type NewSticker } from './StickerPicker';
import { TalkSheet } from './TalkSheet';
import { VoiceSheet } from './VoiceSheet';

type Panel = 'talk' | 'voice' | 'song' | 'link' | 'sticker' | 'mood' | 'tag' | 'book' | 'place' | 'gallery' | 'first';

/** Makes a text box as tall as what is written in it. */
function fit(a: HTMLTextAreaElement | null) {
  if (!a) return;
  a.style.height = 'auto';
  a.style.height = a.scrollHeight + 'px';
}

export function Editor({ entry, isNew, start }: { entry: Entry; isNew: boolean; start?: string }) {
  const books = useApp((s) => s.books);
  const [e, setE] = useState(entry);
  const [panel, setPanel] = useState<Panel | undefined>(start === 'voice' ? 'voice' : undefined);
  const [fresh, setFresh] = useState<Song>();
  const [chosen, choose] = useState<string>();
  const [zoom, setZoom] = useState<number>();
  const [canTalk, setCanTalk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const now = useRef(e);
  now.current = e;
  const dated = useRef(!isNew || entry.media.length > 0);
  const area = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const first = useRef(JSON.stringify(entry));
  const changed = JSON.stringify(e) !== first.current;
  const set = (p: Partial<Entry>) => setE((x) => ({ ...x, ...p }));

  // A copy is kept while writing, so a flat battery costs nothing.
  useEffect(() => {
    if (isEmpty(e) || (!isNew && !changed)) return;
    const t = setTimeout(() => saveDraft({ entry: e, isNew }).catch(() => {}), 500);
    return () => clearTimeout(t);
  }, [e]);
  useEffect(() => { void native.canTalk().then((r) => setCanTalk(r.engine)).catch(() => {}); }, []);
  useEffect(() => fit(area.current), [e.text]);
  useEffect(() => fit(heading.current), [e.title]);
  // The keyboard takes half the screen, so the title is brought back into the part that is left.
  // The story can be taller than that part: there the browser follows the cursor by itself.
  useEffect(() => {
    const keep = () => document.activeElement === heading.current && heading.current?.scrollIntoView({ block: 'center' });
    window.addEventListener('resize', keep);
    return () => window.removeEventListener('resize', keep);
  }, []);
  useEffect(() => {
    if (isNew && !e.place && useApp.getState().settings.autoPlace && dayKey(e.at) === dayKey(Date.now())) {
      native.locate({ quiet: true }).then((p) => p.lat != null && !now.current.place && set({ place: p })).catch(() => {});
    }
  }, []);

  useEffect(() => { if (start === 'gallery') void fromGallery().catch(fail); }, []);

  const leave = async () => {
    if (!isEmpty(e) && (changed || isNew)) {
      const how = await ask({ title: t('Simpan dulu?', 'Save first?'), text: t('Entri ni belum disimpan.', 'This entry isn\'t saved yet.'), options: [{ id: 'save', label: t('Simpan', 'Save'), strong: true }, { id: 'drop', label: isNew ? t('Buang entri', 'Discard entry') : t('Buang perubahan', 'Discard changes') }] });
      if (!how) return;
      if (how === 'save') return void save();
    }
    await saveDraft(undefined).catch(() => {});
    close();
    const kept = new Set(filesOf(entry));
    void dropFiles(filesOf(now.current).filter((f) => isNew || !kept.has(f))).catch(() => {});
  };
  useLayer(() => void leave());

  const save = async () => {
    if (isEmpty(e)) return toast(t('Tulis sesuatu atau tambah media dulu.', 'Write something or add media first.'));
    setSaving(true);
    try {
      await saveEntry(e);
      await saveDraft(undefined);
      if (isNew) {
        replace({ name: 'entry', id: e.id, list: [e.id] });
        toast(t(`Disimpan pada ${longDate(e.at)}, ${clock(e.at)}`, `Saved on ${longDate(e.at)}, ${clock(e.at)}`));
      } else close();
    } catch (x) {
      fail(x);
      setSaving(false);
    }
  };

  /** Adds media, and moves the entry to the day the first photo was made. */
  const add = async (media: Media[]) => {
    if (!media.length) return;
    setE((x) => ({ ...x, media: [...x.media, ...media] }));
    const lead = media.find((m) => m.at && m.kind !== 'audio');
    if (!lead?.at) return;
    const before = now.current;
    const same = Math.abs(lead.at - before.at) < 60_000;
    if (dated.current && !same) {
      const yes = await ask({
        title: t('Ikut masa gambar?', 'Use the photo\'s time?'), text: `${t('Tukar entri ke', 'Change the entry to')} ${weekday(lead.at)}, ${longDate(lead.at)}, ${clock(lead.at)}${lead.lat != null ? t(', berserta lokasi gambar', ', with the photo\'s location') : ''}.`,
        options: [{ id: 'y', label: t('Tukar', 'Change'), strong: true }, { id: 'n', label: t('Kekalkan tarikh sekarang', 'Keep the current date') }],
      });
      if (yes !== 'y') return;
    }
    dated.current = true;
    set({ at: lead.at });
    const spot = media.find((m) => m.lat != null);
    const place = spot && (await nameOf(spot));
    if (place) set({ place });
    if (!same) toast(t(`Tarikh ikut gambar: ${longDate(lead.at)}, ${clock(lead.at)}`, `Date set from the photo: ${longDate(lead.at)}, ${clock(lead.at)}`), { label: t('Batal', 'Undo'), run: () => set({ at: before.at, place: before.place }) });
  };
  const fromGallery = async () => add(await bringIn(await pickFromGallery()));
  const camera = async (kind: 'image' | 'video') => {
    const m = await shoot(kind);
    if (m) await add([m]);
  };
  const act = (w: Way) => (w === 'gallery' ? fromGallery() : w === 'image' || w === 'video' ? camera(w) : undefined);
  const locate = async () => {
    setPanel(undefined);
    setLocating(true);
    const p = await outside(() => native.locate({}));
    setLocating(false);
    if (p?.lat != null) set({ place: p });
  };
  const stick = (all: NewSticker[]) => {
    // Each lands in the next free-looking spot, not on top of the last one.
    const spots = [[0.5, 0.45], [0.25, 0.25], [0.75, 0.3], [0.28, 0.7], [0.74, 0.72], [0.5, 0.18], [0.5, 0.82]];
    const added = all.map((p, i) => ({ ...p, id: newId(), x: spots[(e.stickers.length + i) % 7][0], y: spots[(e.stickers.length + i) % 7][1], s: p.type === 'photo' ? 1.5 : 1, r: Math.random() * 16 - 8 }));
    setE((x) => ({ ...x, stickers: [...x.stickers, ...added] }));
    choose(added[added.length - 1].id);
    setPanel(undefined);
    // The page may be scrolled past the picture, where a new sticker would land unseen.
    scroll.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const pics = visuals(e);
  const play = (m: Media) => void outside(() => native.playVideo({ file: m.file }));
  const show = (m: Media) => setZoom(pics.indexOf(m));
  // Speech goes in where the cursor was, and what was there before can be put back.
  const talkAt = useRef({ before: '', after: '' });
  const spoken = useRef('');
  const talk = () => {
    const { text } = now.current;
    const a = area.current;
    const i = a && a.selectionStart > 0 ? a.selectionStart : text.length;
    spoken.current = text;
    talkAt.current = { before: text.slice(0, i), after: text.slice(i) };
    a?.blur();
    setPanel('talk');
  };
  const heard = (piece: string) => {
    const t = talkAt.current;
    t.before = join(t.before, piece);
    set({ text: t.after && !/^\s/.test(t.after) ? `${t.before} ${t.after}` : t.before + t.after });
  };
  const showHero = pics.length > 0 || e.stickers.length > 0;
  const tools: [string, typeof Camera, () => void][] = [
    ...(canTalk ? [[t('Cakap', 'Talk'), AudioLines, talk] as [string, typeof Camera, () => void]] : []),
    [t('Galeri', 'Gallery'), Images, () => act('gallery')], [t('Kamera', 'Camera'), Camera, () => act('image')], ['Video', Video, () => act('video')], [t('Suara', 'Voice'), Mic, () => setPanel('voice')],
    [t('Lagu', 'Song'), Music, () => setPanel('song')], [t('Stiker', 'Sticker'), Sticker, () => setPanel('sticker')], ['Link', Link2, () => setPanel('link')],
    [t('Lokasi', 'Location'), MapPin, () => (e.place ? setPanel('place') : locate())], [t('Mood', 'Mood'), Smile, () => setPanel('mood')], ['Tag', Hash, () => setPanel('tag')], [t('Pertama', 'First'), Award, () => setPanel('first')],
  ];

  return (
    <div className="screen">
      <div className="bar">
        <button className="icon" onClick={leave} aria-label={t('Tutup', 'Close')}><X /></button>
        <button className="pill" onClick={() => setPanel('book')}><BookOpen size={16} /><span>{books[e.bookId]?.name}</span><ChevronDown size={15} /></button>
        <span className="grow" />
        <button className="btn gold small" disabled={saving} onClick={save}>{t('Simpan', 'Save')}</button>
      </div>
      <div className="scroll" ref={scroll} style={{ padding: '0 0 40px' }}>
        {showHero && (
          <div style={{ padding: '0 18px' }}>
            <div style={{ borderRadius: 22, overflow: 'hidden' }}>
              <Hero e={e} onMedia={show}>
                {e.stickers.length > 0 && <Stage items={e.stickers} chosen={chosen} choose={choose} set={(f) => setE((x) => ({ ...x, stickers: f(x.stickers) }))} />}
              </Hero>
            </div>
          </div>
        )}
        <ShapeBar p={e.stickers.find((x) => x.id === chosen)} set={(shape) => setE((x) => ({ ...x, stickers: x.stickers.map((y) => (y.id === chosen ? { ...y, shape } : y)) }))} />
        {pics.length > 0 && (
          <div className="strip">
            {pics.map((m, i) => (
              <div key={m.id} className={i === 0 ? 'first' : ''}>
                <Pic m={m} onClick={() => i === 0 ? show(m) : setE((x) => ({ ...x, media: [m, ...x.media.filter((y) => y.id !== m.id)] }))} />
                <button className="zap" aria-label={t('Buang', 'Remove')} onClick={() => setE((x) => ({ ...x, media: x.media.filter((y) => y.id !== m.id) }))}><X size={14} /></button>
              </div>
            ))}
          </div>
        )}
        <div style={{ padding: '16px 18px 0', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <label className="pill" style={{ position: 'relative' }}>
              <CalendarClock size={16} color="var(--gold)" /><span>{weekday(e.at).slice(0, 3)}, {longDate(e.at)}, {clock(e.at)}</span>
              <input
                ref={picker} type="datetime-local" aria-label={t('Tarikh dan masa', 'Date and time')} value={inputValue(e.at)} style={{ position: 'absolute', inset: 0, opacity: 0 }}
                onClick={() => { try { picker.current?.showPicker(); } catch { /* The field still opens by itself. */ } }}
                onChange={(x) => { const t = new Date(x.target.value).getTime(); if (t) { dated.current = true; set({ at: t }); } }}
              />
            </label>
            {(e.place || locating) && <button className="pill" onClick={() => setPanel('place')} disabled={locating}><MapPin size={16} color="var(--clay)" /><span>{locating ? t('Mencari lokasi…', 'Finding location…') : e.place!.name || `${e.place!.lat?.toFixed(3)}, ${e.place!.lon?.toFixed(3)}`}</span></button>}
            {e.first && <button className="pill" onClick={() => setPanel('first')}>{e.first.face} {firstName(e.first)}</button>}
            {e.mood != null && <button className="pill" onClick={() => setPanel('mood')}>{MOODS[e.mood].face} {MOODS[e.mood].name}</button>}
            {e.tags.map((t) => <button key={t} className="pill" onClick={() => setPanel('tag')}>#{t}</button>)}
          </div>
          {e.prompt && <div className="row"><p className="asked grow big">{e.prompt}</p><button className="icon" aria-label={t('Buang soalan', 'Remove question')} onClick={() => set({ prompt: undefined })}><X size={17} /></button></div>}
          <textarea
            ref={heading} value={e.title ?? ''} rows={1} placeholder={e.prompt ? t('Tajuk lain, kalau nak', 'Another title, if you like') : t('Tajuk', 'Title')} aria-label={t('Tajuk', 'Title')} enterKeyHint="next" style={{ font: '700 1.45rem/1.2 var(--display)', resize: 'none', overflow: 'hidden' }}
            onChange={(x) => set({ title: x.target.value.replace(/\n+/g, ' ') })}
            onKeyDown={(x) => { if (x.key === 'Enter' && !x.nativeEvent.isComposing) { x.preventDefault(); area.current?.focus(); } }}
          />
          <textarea ref={area} className="prose" value={e.text} rows={5} placeholder={t('Apa cerita?', 'What\'s the story?')} aria-label={t('Cerita', 'Story')} onChange={(x) => set({ text: x.target.value })} style={{ resize: 'none', overflow: 'hidden', minHeight: 140 }} autoFocus={isNew && !entry.media.length && start !== 'voice'} />
          {e.media.filter((m) => m.kind === 'audio').map((m) => <VoiceCard key={m.id} m={m} end={<button className="icon" aria-label={t('Buang', 'Remove')} onClick={() => setE((x) => ({ ...x, media: x.media.filter((y) => y.id !== m.id) }))}><X size={18} /></button>} />)}
          {e.songs.map((s, i) => {
            const setLook = (look: SongLook) => { void saveSettings({ songLook: look }).catch(fail); set({ songs: e.songs.map((x, k) => (k === i ? { ...x, look } : x)) }); };
            return <div key={s.title + i}><SongCard song={s} setLook={setLook} end={<button className="icon" aria-label={t('Buang lagu', 'Remove song')} onClick={() => set({ songs: e.songs.filter((_, k) => k !== i) })}><X size={18} /></button>} /><LookBar song={s} set={setLook} />{s.media && <StartBar song={s} set={(start) => setE((x) => ({ ...x, songs: x.songs.map((y, k) => (k === i ? { ...y, start } : y)) }))} />}</div>;
          })}
          {e.links.map((l) => <div key={l.url} className="pill"><Link2 size={16} style={{ flex: 'none' }} /><span className="grow">{l.url}</span><button aria-label={t('Buang link', 'Remove link')} style={{ padding: 8 }} onClick={() => set({ links: e.links.filter((x) => x !== l) })}><X size={16} /></button></div>)}
        </div>
      </div>
      <div className="tools">{tools.map(([name, Icon, run]) => <button key={name} onClick={run}><Icon size={22} />{name}</button>)}</div>

      <AnimatePresence>{zoom != null && <Viewer all={pics} first={zoom} play={play} close={() => setZoom(undefined)} />}</AnimatePresence>
      <TalkSheet open={panel === 'talk'} close={() => setPanel(undefined)} heard={heard} undo={() => set({ text: spoken.current })} />
      <VoiceSheet open={panel === 'voice'} close={() => setPanel(undefined)} done={(m) => setE((x) => ({ ...x, media: [...x.media, m] }))} />
      <SongPicker open={panel === 'song'} close={() => setPanel(undefined)} done={(s: Song) => { setE((x) => ({ ...x, songs: [...x.songs, { ...s, look: useApp.getState().settings.songLook ?? 'vinyl' }] })); setPanel(undefined); setFresh(s); }} />
      <AnimatePresence>{fresh && <Unveil song={fresh} done={() => setFresh(undefined)} />}</AnimatePresence>
      <StickerPicker open={panel === 'sticker'} close={() => setPanel(undefined)} done={stick} />
      <LinkSheet open={panel === 'link'} close={() => setPanel(undefined)} done={(l) => { if (!e.links.some((x) => x.url === l.url)) set({ links: [...e.links, l] }); setPanel(undefined); }} />
      <TagSheet open={panel === 'tag'} close={() => setPanel(undefined)} tags={e.tags} set={(tags) => set({ tags })} />
      <Sheet open={panel === 'mood'} close={() => setPanel(undefined)} title={t('Macam mana hari ni?', 'How was today?')}>
        <div className="row" style={{ gap: 2, padding: '6px 0 12px' }}>
          {MOODS.map((m, i) => (
            <button key={m.name} onClick={() => { set({ mood: e.mood === i ? undefined : i }); setPanel(undefined); }} style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: '10px 4px', borderRadius: 16, background: e.mood === i ? 'var(--raise)' : 'none', flex: '1 1 0', minWidth: 0 }}>
              <span style={{ fontSize: 36, lineHeight: 1.1 }}>{m.face}</span><span className="small">{m.name}</span>
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet open={panel === 'book'} close={() => setPanel(undefined)} title={t('Simpan dalam buku', 'Save in book')}>
        {Object.values(books).map((b) => <button key={b.id} className="option" onClick={() => { set({ bookId: b.id }); setPanel(undefined); }}><span style={{ width: 22, height: 30, borderRadius: 3, background: b.cover.color }} /><span className="grow">{b.name}</span>{b.id === e.bookId && <strong style={{ color: 'var(--gold)' }}>{t('Dipilih', 'Selected')}</strong>}</button>)}
      </Sheet>
      <FirstSheet open={panel === 'first'} close={() => setPanel(undefined)} first={e.first} set={(first) => set({ first })} />
      <PlaceSheet open={panel === 'place'} close={() => setPanel(undefined)} e={e} set={set} locate={locate} />
    </div>
  );
}

function PlaceSheet({ open, close, e, set, locate }: { open: boolean; close: () => void; e: Entry; set: (p: Partial<Entry>) => void; locate: () => void }) {
  return (
    <Sheet open={open} close={close} title={t('Lokasi', 'Location')}>
      <div style={{ display: 'grid', gap: 12 }}>
        <input className="field" value={e.place?.name ?? ''} placeholder={t('Nama tempat', 'Place name')} aria-label={t('Nama tempat', 'Place name')} onChange={(x) => set({ place: { ...e.place, name: x.target.value, address: undefined } })} />
        <button className="btn wide" onClick={locate}><MapPin size={18} /> {t('Guna lokasi sekarang', 'Use my current location')}</button>
        <button className="btn wide" style={{ background: 'none', color: 'var(--danger)' }} onClick={() => { set({ place: undefined }); close(); }}>{t('Buang lokasi', 'Remove location')}</button>
      </div>
    </Sheet>
  );
}

function LinkSheet({ open, close, done }: { open: boolean; close: () => void; done: (l: { url: string }) => void }) {
  const [v, setV] = useState('');
  const link = cleanLink(v);
  useEffect(() => { if (open) setV(''); }, [open]);
  return (
    <Sheet open={open} close={close} title={t('Tambah link', 'Add a link')}>
      <form style={{ display: 'grid', gap: 12 }} onSubmit={(x) => { x.preventDefault(); if (link) done(link); }}>
        <input className="field" autoFocus inputMode="url" autoCapitalize="none" placeholder={t('Tampal link YouTube, Spotify atau apa-apa', 'Paste a YouTube, Spotify or any other link')} aria-label="Link" value={v} onChange={(x) => setV(x.target.value)} />
        <button className="btn gold wide" disabled={!link}>{t('Tambah', 'Add')}</button>
      </form>
    </Sheet>
  );
}

function TagSheet({ open, close, tags, set }: { open: boolean; close: () => void; tags: string[]; set: (t: string[]) => void }) {
  const entries = useApp((s) => s.entries);
  const [v, setV] = useState('');
  const known = open ? [...new Set(Object.values(entries).flatMap((e) => e.tags))].filter((t) => !tags.includes(t) && t.includes(v.trim().toLowerCase())).slice(0, 14) : [];
  const add = (raw: string) => {
    const t = raw.trim().replace(/^#+/, '').replace(/\s+/g, '-').toLowerCase();
    if (t && !tags.includes(t)) set([...tags, t]);
    setV('');
  };
  return (
    <Sheet open={open} close={close} title="Tag">
      <form style={{ display: 'grid', gap: 14 }} onSubmit={(x) => { x.preventDefault(); add(v); }}>
        <div className="row"><input className="field" placeholder={t('keluarga, kerja, jalan-jalan', 'family, work, travel')} aria-label={t('Tag baru', 'New tag')} value={v} onChange={(x) => setV(x.target.value)} /><button className="btn gold" disabled={!v.trim()}>{t('Tambah', 'Add')}</button></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {tags.map((g) => <button type="button" key={g} className="chip on" onClick={() => set(tags.filter((x) => x !== g))} aria-label={t(`Buang tag ${g}`, `Remove tag ${g}`)}>#{g} <X size={14} /></button>)}
          {known.map((t) => <button type="button" key={t} className="chip" onClick={() => add(t)}>#{t}</button>)}
        </div>
      </form>
    </Sheet>
  );
}
