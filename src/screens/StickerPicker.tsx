import { ImagePlus, X } from 'lucide-react';
import { useState } from 'react';
import { ART, artSvg } from '../lib/art';
import { bringIn } from '../lib/add';
import { src } from '../lib/native';
import { pickFromGallery } from '../lib/start';
import { PACKS, packUrl } from '../lib/stickers';
import { dropFiles, fail, saveSettings, toast, useApp } from '../lib/store';
import type { Media, Placed } from '../lib/types';
import { Sheet } from '../ui/kit';

export type NewSticker = Omit<Placed, 'id' | 'x' | 'y' | 's' | 'r'>;
const EMOJI = [...'😀😂🥹😍🥰😎🤩😴😭😡🤗🫶👍👏🙏💪👶👧👦👨👩👵👴🐱🐶🐰🐻🦋🐟🐥🌸🌹🌻🌴🍀🌈🌙⭐🔥✨🎉🎂🎁🎈🍔🍕🍜🍚🍦🍉🥭☕🧋🚗🛵✈⛵🏠🏝⛰🕌🎮⚽🏸🎧🎤📚💼💡💰❤🧡💛💚💙💜🤍'];
const INKS = ['#ffffff', '#f2c979', '#ff9d7e', '#8fc1ff', '#1a2c40'];
const WORDS = Object.keys(ART).filter((k) => k.startsWith('kata-'));
const DRAWN = Object.keys(ART).filter((k) => !k.startsWith('kata-'));
const TABS: [string, string][] = [['photo', 'Gambar sendiri'], ...PACKS.map((p): [string, string] => [p.id, p.name]), ['drawn', 'Pita & ikon'], ['words', 'Kata'], ['text', 'Tulis sendiri'], ['emoji', 'Emoji']];

export function StickerPicker({ open, close, done }: { open: boolean; close: () => void; done: (p: NewSticker[]) => void }) {
  const mine = useApp((s) => s.settings.myStickers);
  const [tab, setTab] = useState(PACKS[0].id);
  const [words, setWords] = useState('');
  const [ink, setInk] = useState(INKS[0]);
  const stick = (m: Media): NewSticker => ({ type: 'photo', ref: m.id, media: m, shape: /\.(gif|png|webp)$/i.test(m.file) ? 'cut' : 'print' });
  /** Goes straight onto the page. The shape can be changed there. */
  const add = async () => {
    const uris = (await pickFromGallery()).slice(0, 20);
    if (!uris.length) return;
    const all = await bringIn(uris);
    const media = all.filter((m) => m.kind === 'image' && m.thumb);
    const other = all.filter((m) => !media.includes(m));
    if (other.length) void dropFiles(other.map((m) => m.file)).catch(fail);
    if (!media.length) return all.length ? toast('Pilih gambar atau GIF. Video tak boleh jadi stiker.') : undefined;
    await saveSettings({ myStickers: [...media, ...useApp.getState().settings.myStickers] }).catch(fail);
    done(media.slice(0, 6).map(stick));
  };
  const art = (ids: string[], cols: number) => <div className="stickers" style={{ '--cols': cols } as React.CSSProperties}>{ids.map((id) => <button key={id} aria-label={`Stiker ${id.replace('kata-', '')}`} onClick={() => done([{ type: 'art', ref: id }])} dangerouslySetInnerHTML={{ __html: artSvg(id) }} />)}</div>;
  const pack = PACKS.find((p) => p.id === tab);
  return (
    <Sheet open={open} close={close} title="Stiker">
      <div className="hscroll" style={{ paddingBottom: 16, position: 'sticky', top: 0, zIndex: 1, background: 'var(--bg)' }}>
        {TABS.map(([id, n]) => <button key={id} className={'chip' + (tab === id ? ' on' : '')} onClick={(e) => { setTab(id); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }}>{n}</button>)}
      </div>
      <div key={tab} style={{ height: '52vh', containerType: 'inline-size' }}>
        {pack && <div className="stickers" style={{ '--cols': pack.id.startsWith('met') ? 4 : 5 } as React.CSSProperties}>{pack.refs.map((ref) => <button key={ref} aria-label="Stiker" onClick={() => done([{ type: 'pack', ref }])}><img src={packUrl(ref)} alt="" loading="lazy" decoding="async" /></button>)}</div>}
        {tab === 'drawn' && art(DRAWN, 4)}
        {tab === 'words' && art(WORDS, 3)}
        {tab === 'emoji' && <div className="stickers" style={{ '--cols': 6 } as React.CSSProperties}>{EMOJI.map((x) => <button key={x} style={{ fontSize: 34, textAlign: 'center', lineHeight: 1.3 }} onClick={() => done([{ type: 'emoji', ref: x }])}>{x}</button>)}</div>}
        {tab === 'text' && (
          <form style={{ display: 'grid', gap: 16 }} onSubmit={(e) => { e.preventDefault(); if (words.trim()) { done([{ type: 'text', ref: words.trim(), color: ink }]); setWords(''); } }}>
            <input className="field" maxLength={60} placeholder="Tulis sesuatu" aria-label="Tulisan stiker" value={words} onChange={(e) => setWords(e.target.value)} />
            <div className="row">{INKS.map((c) => <button type="button" key={c} aria-label={`Warna ${c}`} onClick={() => setInk(c)} style={{ width: 40, height: 40, borderRadius: 20, background: c, boxShadow: ink === c ? '0 0 0 3px var(--bg), 0 0 0 6px var(--gold)' : '0 0 0 1px var(--line)' }} />)}</div>
            <button className="btn gold wide" disabled={!words.trim()}>Tampal</button>
          </form>
        )}
        {tab === 'photo' && (
          <>
            <button className="btn gold wide" onClick={() => add().catch(fail)}><ImagePlus size={19} /> Pilih gambar atau GIF</button>
            <p className="small soft" style={{ padding: '10px 0 16px' }}>{mine.length ? 'Tekan gambar untuk tampal semula.' : 'Gambar terus ditampal pada muka surat. Bentuknya boleh ditukar di situ.'}</p>
            <div className="stickers" style={{ '--cols': 3 } as React.CSSProperties}>
              {mine.map((m) => (
                <div key={m.id} style={{ position: 'relative' }}>
                  <button style={{ width: '100%' }} onClick={() => done([stick(m)])} aria-label="Guna gambar ni"><img src={src.thumb(m)} alt="" loading="lazy" style={{ aspectRatio: '1', objectFit: 'cover', borderRadius: 14 }} /></button>
                  <button className="zap" aria-label="Buang dari koleksi" onClick={() => saveSettings({ myStickers: mine.filter((x) => x.id !== m.id) }).then(() => dropFiles([m.file])).catch(fail)}><X size={14} /></button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
