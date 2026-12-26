import { ArrowLeft, ImagePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { bringIn } from '../lib/add';
import { t } from '../lib/lang';
import { PALETTES, paletteOf } from '../lib/look';
import { pickFromGallery } from '../lib/start';
import { close, dropFiles, fail, saveSettings, toast, useApp } from '../lib/store';
import type { Settings } from '../lib/types';

/** Colours, light and dark, the photo behind everything, and the writing. */
export function Look() {
  const s = useApp((x) => x.settings);
  const [blur, setBlur] = useState(s.wall?.blur ?? 0.5);
  const put = (p: Partial<Settings>) => void saveSettings(p).catch(fail);
  const light = s.theme === 'light' || (s.theme === 'auto' && !matchMedia('(prefers-color-scheme: dark)').matches);
  const choose = async () => {
    const [m] = await bringIn((await pickFromGallery()).slice(0, 1));
    if (!m) return;
    if (m.kind !== 'image') {
      void dropFiles([m.file]).catch(() => {});
      return toast(t('Pilih gambar, bukan video.', 'Choose a photo, not a video.'));
    }
    const old = s.wall?.photo.file;
    await saveSettings({ wall: { photo: m, blur } });
    if (old) await dropFiles([old]);
  };
  const clear = async () => {
    const old = s.wall!.photo.file;
    await saveSettings({ wall: undefined });
    await dropFiles([old]);
  };
  const chips = <K extends 'theme' | 'font'>(key: K, all: [Settings[K], string][]) => (
    <div className="hscroll">{all.map(([id, n]) => <button key={id} className={'chip' + (s[key] === id ? ' on' : '')} aria-pressed={s[key] === id} onClick={() => put({ [key]: id })}>{n}</button>)}</div>
  );
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><h2>{t('Tema dan latar', 'Theme and background')}</h2></div>
      <div className="scroll" style={{ display: 'grid', alignContent: 'start', gridTemplateColumns: 'minmax(0, 1fr)', gap: 26 }}>
        <section>
          <h3 style={{ padding: '10px 0 12px' }}>{t('Warna', 'Colour')}</h3>
          <div className="palettes">
            {PALETTES.map((p) => {
              const [bg, , card, raise, gold] = p[light ? 'light' : 'dark'];
              const on = paletteOf(s.palette).id === p.id;
              return (
                <button key={p.id} aria-pressed={on} className={on ? 'on' : ''} onClick={() => put({ palette: p.id })}>
                  <span style={{ background: bg }}><i style={{ background: gold, width: '46%' }} /><i style={{ background: card, height: 26 }} /><i style={{ background: raise, width: '70%' }} /></span>{p.name}
                </button>
              );
            })}
          </div>
        </section>
        <section>
          <h3 style={{ paddingBottom: 12 }}>{t('Gambar latar', 'Background photo')}</h3>
          <div className="card" style={{ padding: 16, display: 'grid', gap: 14 }}>
            <p className="small soft">{t('Gambar kau sendiri di belakang semua muka surat, dikaburkan. App akan melaraskan warnanya supaya tulisan senang dibaca.', 'Your own photo behind every page, blurred. The app adjusts its colours so text stays easy to read.')}</p>
            <button className="btn gold wide" onClick={() => choose().catch(fail)}><ImagePlus size={19} /> {s.wall ? t('Tukar gambar', 'Change photo') : t('Pilih gambar', 'Choose a photo')}</button>
            {s.wall && (
              <>
                <label><span className="small">{t('Kabur', 'Blur')}</span>
                  <input type="range" className="seek" min={0} max={1} step={0.05} value={blur} style={{ '--at': `${blur * 100}%` } as React.CSSProperties} onChange={(e) => setBlur(+e.target.value)} onPointerUp={(e) => put({ wall: { ...s.wall!, blur: +e.currentTarget.value } })} />
                </label>
                <button className="btn wide" onClick={() => clear().catch(fail)}><Trash2 size={18} /> {t('Buang gambar latar', 'Remove background photo')}</button>
              </>
            )}
          </div>
        </section>
        <section><h3 style={{ paddingBottom: 12 }}>{t('Siang atau malam', 'Light or dark')}</h3>{chips('theme', [['dark', t('Malam', 'Dark')], ['light', t('Siang', 'Light')], ['auto', t('Ikut telefon', 'Same as phone')]])}</section>
        <section><h3 style={{ paddingBottom: 12 }}>{t('Tulisan', 'Font')}</h3>{chips('font', [['sans', t('Kemas', 'Clean')], ['serif', t('Buku', 'Book')], ['hand', t('Tangan', 'Handwritten')]])}</section>
      </div>
    </div>
  );
}
