import { ExternalLink, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { findEmoji, GifError, gifKey, insideRef, keepEmoji, loadEmoji, searchGifs, type Emoji, type Found, type GifKind } from '../lib/gifs';
import { t } from '../lib/lang';
import { native } from '../lib/native';
import { packUrl } from '../lib/stickers';
import { fail, saveSettings, toast, useApp } from '../lib/store';
import type { NewSticker } from './StickerPicker';

const IDEAS = ['laughing', 'happy', 'love', 'crying', 'wow', 'dancing', 'sleepy', 'angry', 'thank you', 'good night', 'birthday', 'cat', 'baby', 'food'];
const KINDS: [GifKind, string][] = [['stickers', t('Stiker', 'Stickers')], ['gifs', 'GIF'], ['static-memes', 'Meme']];
// Opening the search again shows what it showed.
let last: { q: string; kind: GifKind } = { q: '', kind: 'stickers' };

/** Moving stickers by what is typed: animated emoji, and whatever KLIPY finds. */
export function GifSearch({ done }: { done: (p: NewSticker[]) => void }) {
  const [q, setQ] = useState(last.q);
  const [kind, setKind] = useState(last.kind);
  const [all, setAll] = useState<Emoji[]>([]);
  const [busy, setBusy] = useState('');
  useApp((s) => s.settings.gifKey);
  const key = gifKey();
  const term = q.trim();
  useEffect(() => { last = { q, kind }; }, [q, kind]);
  useEffect(() => { void loadEmoji().then(setAll).catch(fail); }, []);
  const faces = term ? findEmoji(all, term) : [];
  const emoji = async (e: Emoji) => {
    const ref = insideRef(e);
    if (ref) return done([{ type: 'pack', ref }]);
    if (busy) return;
    setBusy(e.code);
    try {
      const media = await keepEmoji(e);
      done([{ type: 'photo', ref: media.id, media, shape: 'cut' }]);
    } catch { toast(t('Emoji ni perlukan internet untuk kali pertama.', 'This emoji needs the internet the first time.')); }
    setBusy('');
  };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, paddingBottom: 20 }}>
      <label className="field row">
        <Search size={19} />
        <input placeholder={key ? 'Search KLIPY' : t('Cari emoji bergerak', 'Search animated emoji')} aria-label={t('Cari GIF', 'Search GIFs')} enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        {q && <button aria-label={t('Kosongkan', 'Clear')} onClick={() => setQ('')}><X size={18} /></button>}
      </label>
      <div className="hscroll">{IDEAS.map((x) => <button key={x} className={'chip' + (x === term ? ' on' : '')} onClick={() => setQ(x === term ? '' : x)}>{x}</button>)}</div>
      {faces.length > 0 && (
        <div className="hscroll emos" key={term}>
          {faces.map((e) => {
            const ref = insideRef(e);
            return <button key={e.code} className={busy === e.code ? 'busy' : ''} aria-label={t(`Emoji bergerak ${e.face}`, `Animated emoji ${e.face}`)} onClick={() => void emoji(e)}>{ref ? <img src={packUrl(ref)} alt="" /> : e.face}</button>;
          })}
        </div>
      )}
      {!key && term && !faces.length && all.length > 0 && <p className="small soft">{t('Tak jumpa emoji untuk perkataan tu.', 'No emoji for that word.')}</p>}
      {key ? (
        <>
          <div className="seg" role="tablist">{KINDS.map(([id, name]) => <button key={id} role="tab" aria-selected={kind === id} className={kind === id ? 'on' : ''} onClick={() => setKind(id)}>{name}</button>)}</div>
          <Results key={kind + key} kind={kind} term={term} pick={(f) => done([{ type: 'photo', ref: f.id, web: f.web, shape: 'cut' }])} />
          <p className="small soft">{t('Powered by KLIPY. GIF ni dibuka dari internet, jadi ia tak nampak masa offline.', 'Powered by KLIPY. These GIFs are shown from the internet, so they don\'t appear offline.')}</p>
        </>
      ) : <KeyCard />}
    </div>
  );
}

function Results({ kind, term, pick }: { kind: GifKind; term: string; pick: (f: Found) => void }) {
  const [got, setGot] = useState<{ term: string; list: Found[]; page: number; more: boolean }>();
  const [bad, setBad] = useState<GifError>();
  const [turn, setTurn] = useState(0);
  const [more, setMore] = useState(false);
  useEffect(() => {
    let old = false;
    setBad(undefined);
    setMore(false);
    const wait = setTimeout(() => {
      searchGifs(kind, term, 1).then((r) => !old && setGot({ term, page: 1, ...r }), (e) => !old && setBad(e));
    }, got ? 600 : 0);
    return () => { old = true; clearTimeout(wait); };
  }, [term, turn]);
  const next = () => {
    if (!got || more) return;
    setMore(true);
    searchGifs(kind, got.term, got.page + 1)
      .then((r) => setGot((g) => (g === got ? { ...got, page: got.page + 1, more: r.more, list: [...got.list, ...r.list.filter((x) => !got.list.some((y) => y.id === x.id))] } : g)), fail)
      .finally(() => setMore(false));
  };
  if (bad) return (
    <div style={{ display: 'grid', gap: 12, justifyItems: 'start' }}>
      <p className="small soft">{bad.message}</p>
      <button className="chip" onClick={() => setTurn(turn + 1)}>{t('Cuba lagi', 'Try again')}</button>
      {bad.badKey && <KeyCard />}
    </div>
  );
  if (!got) return <div className="gifs waiting">{[1.2, 0.9, 1.5, 1, 1.3, 0.8, 1.1, 1.4].map((a, i) => <i key={i} style={{ '--a': a } as React.CSSProperties} />)}</div>;
  if (!got.list.length) return <p className="small soft">{t('Tak jumpa apa-apa. Cuba perkataan English, contohnya "laughing".', 'Nothing found. Try another word, such as "laughing".')}</p>;
  return (
    <>
      <div className="gifs" style={{ opacity: got.term === term ? 1 : 0.45 }}>
        {got.list.map((f) => (
          <button key={f.id} style={{ '--a': Math.min(2.6, Math.max(0.5, f.small.w / f.small.h)) } as React.CSSProperties} aria-label={f.title || 'GIF'} onClick={() => pick(f)}>
            <img src={f.small.url} alt="" loading="lazy" decoding="async" className={f.small.flat ? 'flat' : ''} />
          </button>
        ))}
      </div>
      {got.more && got.term === term && <button className="btn wide" disabled={more} onClick={next}>{t('Tunjuk lagi', 'Show more')}</button>}
    </>
  );
}

/** Where the writer puts a key of their own, when this app came without one. */
function KeyCard() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const key = text.trim();
  const put = async () => {
    setBusy(true);
    try {
      await searchGifs('stickers', '', 1, key);
      await saveSettings({ gifKey: key });
      toast(t('Siap. Carian GIF dah hidup.', 'Done. GIF search is on.'));
    } catch (e) { fail(e); }
    setBusy(false);
  };
  return (
    <form className="card" style={{ display: 'grid', gap: 12, padding: 16, width: '100%' }} onSubmit={(e) => { e.preventDefault(); if (key && !busy) void put(); }}>
      <strong>{t('Hidupkan carian GIF dan meme', 'Turn on GIF and meme search')}</strong>
      <p className="small soft">{t('GIF datang dari KLIPY, dan KLIPY minta satu kunci percuma. Buka laman tu, daftar, buat API key, lepas tu tampal kat sini.', 'GIFs come from KLIPY, which asks for a free key. Open the site, sign up, create an API key, then paste it here.')}</p>
      <button type="button" className="chip" style={{ justifySelf: 'start' }} onClick={() => void native.openLink({ url: 'https://partner.klipy.com' }).catch(fail)}><ExternalLink size={16} /> partner.klipy.com</button>
      <input className="field" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder={t('Tampal kunci', 'Paste the key')} aria-label={t('Kunci KLIPY', 'KLIPY key')} value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn gold wide" disabled={!key || busy}>{busy ? t('Menyemak', 'Checking') : t('Guna kunci ni', 'Use this key')}</button>
    </form>
  );
}
