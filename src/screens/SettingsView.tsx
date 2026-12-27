import { ArrowLeft, ArchiveRestore, Camera, Images, Languages, LayoutGrid, Palette, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import icon from '../assets/icon.webp';
import { useAuto } from '../lib/auto';
import { exportAll, importAll } from '../lib/backup';
import { bytes, clock, longDate } from '../lib/dates';
import { amount, lang, t } from '../lib/lang';
import { hashPin, newSalt } from '../lib/lock';
import { paletteOf } from '../lib/look';
import { native } from '../lib/native';
import { changeLang, LANGS } from '../lib/relang';
import { EVERY, FROM, hhmm, minutesOf, timesOf, UNTIL } from '../lib/remind';
import { outside } from '../lib/start';
import { applyReminder, close, eraseEntry, fail, live, open, restoreEntry, saveSettings, toast, useApp } from '../lib/store';
import { ask, Sheet, Switch } from '../ui/kit';
import { EntryCard } from '../ui/pieces';
import { Keypad } from './Lock';
import { Auto, Family, Group } from './SettingsParts';

const Time = ({ label, value, set }: { label: string; value: number; set: (t: number) => void }) => (
  <label className="option"><span className="grow">{label}</span><input type="time" style={{ width: 120, textAlign: 'right' }} value={hhmm(value)} onChange={(e) => { const t = minutesOf(e.target.value); if (t !== undefined) set(t); }} /></label>
);

export function SettingsView() {
  const s = useApp((x) => x.settings);
  const entries = useApp((x) => x.entries);
  const [room, setRoom] = useState<{ used: number; free: number }>();
  const last = Math.max(s.lastBackup ?? 0, useAuto((x) => x.auto?.ok) ?? 0);
  const [pinning, setPinning] = useState(false);
  const first = useRef('');
  const [again, setAgain] = useState(false);
  const dead = Object.values(entries).filter((e) => e.deletedAt).length;
  useEffect(() => void native.storage().then(setRoom).catch(() => {}), [entries]);
  const put = (p: Parameters<typeof saveSettings>[0]) => void saveSettings(p).catch(fail);
  const r = s.reminder;
  const remind = (p: Partial<typeof r>) => void applyReminder({ ...r, ...p }).catch(fail);
  const bring = async () => {
    const r = await outside(importAll);
    if (!r) return;
    const bits = [t(`${r.added} entri masuk`, `${amount(r.added, '', 'entry', 'entries')} added`), r.updated && t(`${r.updated} dikemas kini`, `${r.updated} updated`), r.same && t(`${r.same} memang dah ada`, `${r.same} already here`), r.missing && t(`${r.missing} fail media tak dijumpai dalam ZIP`, `${amount(r.missing, '', 'media file')} not found in the ZIP`)].filter(Boolean);
    await ask({ title: t(`Import dari ${r.from} siap`, `Import from ${r.from} finished`), text: bits.join(', ') + '.', options: [{ id: 'ok', label: t('Okey', 'OK'), strong: true }] });
  };
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><h2>{t('Tetapan', 'Settings')}</h2></div>
      <div className="scroll">
        <section className="card" style={{ padding: 16, display: 'grid', gap: 12, margin: '6px 0 14px' }}>
          <div className="row"><Languages size={20} /><h3>Bahasa / Language</h3></div>
          <div className="often">{LANGS.map(([id, name]) => <button key={id} lang={id} className={'chip' + (lang() === id ? ' on' : '')} aria-pressed={lang() === id} onClick={() => void changeLang(id, 'settings').catch(fail)}>{name}</button>)}</div>
        </section>
        <div className="card" style={{ padding: 18, display: 'grid', gap: 14 }}>
          <div className="row">
            <img src={icon} alt="" width={56} height={56} style={{ borderRadius: 16 }} />
            <div><h2>Backup</h2><p className="small soft">{last ? t(`Kali terakhir ${longDate(last)}, ${clock(last)}`, `Last backup ${longDate(last)}, ${clock(last)}`) : t('Belum pernah backup', 'Never backed up')}</p></div>
          </div>
          <p className="small soft">{t('Satu fail ZIP dengan semua entri, gambar, video dan suara dalam kualiti asal. Simpan dalam Google Drive atau komputer.', 'One ZIP file with all your entries, photos, videos and voice notes in original quality. Keep it in Google Drive or on a computer.')}</p>
          <button className="btn gold wide" onClick={() => outside(exportAll)}><Upload size={18} /> {t('Export semua', 'Export everything')}</button>
          <button className="btn wide" onClick={bring}><ArchiveRestore size={18} /> Import</button>
          <p className="small soft">{t('Boleh import ZIP dari Timeless Journey, Journey dan Day One. Entri yang dah ada tak akan berganda.', 'You can import a ZIP from Timeless Journey, Journey or Day One. Entries you already have won\'t be doubled.')}</p>
        </div>

        <Auto />
        <Family />

        <Group title={t('Rupa', 'Appearance')}>
          <label className="option"><span className="grow">{t('Nama panggilan', 'Nickname')}</span><input style={{ width: 150, textAlign: 'right' }} placeholder={t('Nama kau', 'Your name')} maxLength={24} defaultValue={s.name} onBlur={(e) => put({ name: e.target.value.trim() })} /></label>
          <button className="option" onClick={() => open({ name: 'look' })}><Palette size={19} /><span className="grow">{t('Tema, latar dan tulisan', 'Theme, background and font')}</span><span className="soft">{paletteOf(s.palette).name}</span></button>
        </Group>

        <Group title={t('Setiap hari', 'Every day')}>
          <div className="option"><span className="grow">{t('Ingatkan aku menulis', 'Remind me to write')}<br /><span className="small soft">{t('Dengan satu soalan setiap kali', 'With a question each time')}</span></span><Switch label={t('Peringatan menulis', 'Writing reminder')} on={r.on} set={(on) => remind({ on })} /></div>
          {r.on && <div className="option" style={{ display: 'block', paddingBottom: 14 }}>
            <p style={{ padding: '6px 0 10px' }}>{t('Berapa kerap', 'How often')}</p>
            <div className="often">{[0, ...EVERY].map((n) => <button key={n} className={'chip' + ((r.every ?? 0) === n ? ' on' : '')} aria-pressed={(r.every ?? 0) === n} onClick={() => remind({ every: n })}>{n ? t(`${n} jam`, amount(n, '', 'hour')) : t('Sekali', 'Once')}</button>)}</div>
          </div>}
          {r.on && !r.every && <Time label={t('Pukul', 'At')} value={r.hour * 60 + r.minute} set={(t) => remind({ hour: Math.floor(t / 60), minute: t % 60 })} />}
          {r.on && !!r.every && <>
            <Time label={t('Mula pukul', 'Start at')} value={r.from ?? FROM} set={(from) => remind({ from })} />
            <div className="option"><span className="grow">{t('Sepanjang malam juga', 'Through the night too')}<br /><span className="small soft">{t('Berbunyi masa kau tidur pun', 'Even while you\'re asleep')}</span></span><Switch label={t('Sepanjang malam juga', 'Through the night too')} on={!!r.allNight} set={(allNight) => remind({ allNight })} /></div>
            {!r.allNight && <Time label={t('Sampai pukul', 'Until')} value={r.until ?? UNTIL} set={(until) => remind({ until })} />}
            <div className="option" style={{ display: 'block', paddingBottom: 14 }}>
              <p className="small soft" style={{ padding: '6px 0 8px' }}>{amount(timesOf(r).length, 'kali sehari', 'time a day', 'times a day')}</p>
              <div className="times" aria-label={t('Masa peringatan', 'Reminder times')}>{timesOf(r).map((t) => <span key={t}>{hhmm(t)}</span>)}</div>
            </div>
          </>}
          <button className="option" onClick={() => open({ name: 'throwback' })}><Images size={19} /><span className="grow">Throwback<br /><span className="small soft">{t('Gambar lama dari phone dan Google Photos', 'Old photos from your phone and Google Photos')}</span></span></button>
          <div className="option"><span className="grow">{t('Tambah lokasi sendiri', 'Add location automatically')}<br /><span className="small soft">{t('Untuk entri baru pada hari yang sama', 'For new entries on the same day')}</span></span><Switch label={t('Tambah lokasi sendiri', 'Add location automatically')} on={s.autoPlace} set={async (on) => {
            if (on && !(await outside(() => native.locate({})))) return;
            put({ autoPlace: on });
          }} /></div>
        </Group>

        <Group title={t('Kunci', 'Lock')}>
          <div className="option"><span className="grow">{t('Kunci dengan PIN', 'Lock with a PIN')}<br /><span className="small soft">{t('Tutup app daripada mata orang lain', 'Keep other people out of the app')}</span></span><Switch label={t('Kunci dengan PIN', 'Lock with a PIN')} on={!!s.pin} set={(on) => { if (on) { first.current = ''; setAgain(false); setPinning(true); } else put({ pin: undefined }); }} /></div>
          {s.pin && <div className="option"><span className="grow">{t('Cap jari', 'Fingerprint')}</span><Switch label={t('Cap jari', 'Fingerprint')} on={s.pin.finger} set={async (finger) => { if (finger && !(await outside(() => native.fingerprint()))?.ok) return toast(t('Cap jari tak dapat disahkan.', 'Your fingerprint couldn\'t be confirmed.')); put({ pin: { ...s.pin!, finger } }); }} /></div>}
        </Group>

        <Group title="Widget">
          <button className="option" onClick={() => void outside(() => native.addWidget({ kind: 'capture' }))}><Camera size={19} /><span className="grow">{t('Tangkap atau tulis', 'Capture or write')}<br /><span className="small soft">{t('Terus ke kamera, atau terus menulis', 'Straight to the camera, or straight to writing')}</span></span></button>
          <button className="option" onClick={() => void outside(() => native.addWidget({ kind: 'memory' }))}><LayoutGrid size={19} /><span className="grow">{t('Kenangan dan soalan', 'Memories and a question')}<br /><span className="small soft">{t('Gambar lama dan soalan hari ini', 'An old photo and today\'s question')}</span></span></button>
          <p className="small soft option">{t('Tekan satu untuk letak dekat home screen.', 'Tap one to put it on your home screen.')}</p>
          {s.pin && <div className="option"><span className="grow">{t('Tunjuk gambar dalam widget', 'Show photos in the widget')}<br /><span className="small soft">{t('Orang lain boleh nampak tanpa PIN', 'Others can see them without the PIN')}</span></span><Switch label={t('Tunjuk gambar dalam widget', 'Show photos in the widget')} on={!!s.widgetPhotos} set={(widgetPhotos) => put({ widgetPhotos })} /></div>}
        </Group>

        <Group title={t('Jurnal', 'Journal')}>
          <div className="option"><span className="grow">{t('Entri', 'Entries')}</span><span className="soft">{live(entries).length}</span></div>
          {room && <div className="option"><span className="grow">{t('Ruang digunakan', 'Space used')}</span><span className="soft">{bytes(room.used)}, {t(`baki ${bytes(room.free)}`, `${bytes(room.free)} free`)}</span></div>}
          <button className="option" onClick={() => open({ name: 'trash' })}><Trash2 size={19} /><span className="grow">{t('Tong sampah', 'Trash')}</span><span className="soft">{dead}</span></button>
        </Group>
        <p className="small soft" style={{ paddingTop: 22 }}><strong>{t('Versi', 'Version')} {__VERSION__}</strong><br />{t('Stiker: The Metropolitan Museum of Art (CC0), Fluent Emoji oleh Microsoft (MIT) dan Noto Animated Emoji oleh Google (CC BY 4.0). Carian GIF oleh KLIPY. Perkataan emoji: Emojibase (MIT). Carian lagu oleh iTunes. Nama tempat: Overture Maps Foundation (CDLA Permissive 2.0) dan Foursquare (Apache 2.0). Cakap jadi tulisan: whisper.cpp (MIT) dan Malaysian Whisper oleh Mesolitica.', 'Stickers: The Metropolitan Museum of Art (CC0), Fluent Emoji by Microsoft (MIT) and Noto Animated Emoji by Google (CC BY 4.0). GIF search by KLIPY. Emoji words: Emojibase (MIT). Song search by iTunes. Place names: Overture Maps Foundation (CDLA Permissive 2.0) and Foursquare (Apache 2.0). Speech to text: whisper.cpp (MIT) and Malaysian Whisper by Mesolitica.')}</p>
        <p className="small soft" style={{ padding: '24px 4px 0' }}>{t('Jurnal ni disimpan dalam telefon kau sahaja. Kalau app dibuang, isinya hilang sekali, jadi export dulu.', 'This journal is stored only on your phone. If you uninstall the app, everything in it goes too, so export first.')}</p>
      </div>
      <Sheet open={pinning} close={() => setPinning(false)}>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 22, paddingBottom: 8 }} className="padlock">
          <Keypad title={again ? t('Ulang PIN tu', 'Repeat the PIN') : t('Pilih PIN 4 angka', 'Choose a 4-digit PIN')} onFull={async (p) => {
            if (!first.current) { first.current = p; setAgain(true); return true; }
            if (p !== first.current) { first.current = ''; setAgain(false); toast(t('PIN tak sama. Cuba dari mula.', 'The PINs don\'t match. Start again.')); return false; }
            const salt = newSalt();
            await saveSettings({ pin: { salt, hash: await hashPin(p, salt), finger: false } });
            setPinning(false);
            toast(t('PIN dah hidup. Jangan lupa, PIN tak boleh dipulihkan.', 'Your PIN is on. Don\'t forget it, because it can\'t be recovered.'));
            return true;
          }} />
        </div>
      </Sheet>
    </div>
  );
}

export function Trash() {
  const entries = useApp((x) => x.entries);
  const [e, setE] = useState<string>();
  const list = Object.values(entries).filter((x) => x.deletedAt).sort((a, b) => b.deletedAt! - a.deletedAt!);
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label={t('Kembali', 'Back')}><ArrowLeft /></button><h2>{t('Tong sampah', 'Trash')}</h2></div>
      <div className="scroll">
        <p className="soft" style={{ paddingBottom: 16 }}>{list.length ? t('Entri dipadam terus selepas 30 hari.', 'Entries are deleted for good after 30 days.') : t('Kosong. Entri yang dibuang akan tunggu 30 hari di sini.', 'Empty. Deleted entries wait here for 30 days.')}</p>
        {list.map((x) => <EntryCard key={x.id} e={x} onClick={() => setE(x.id)} />)}
      </div>
      <Sheet open={!!e} close={() => setE(undefined)} title={t('Entri dibuang', 'Deleted entry')}>
        <button className="option" onClick={() => { restoreEntry(e!).then(() => toast(t('Entri dah kembali.', 'The entry is back.'))).catch(fail); setE(undefined); }}><ArchiveRestore size={20} /> {t('Pulangkan', 'Restore')}</button>
        <button className="option" style={{ color: 'var(--danger)' }} onClick={async () => { const id = e!; setE(undefined); if (await ask({ title: t('Padam terus?', 'Delete for good?'), text: t('Gambar dan video di dalamnya turut hilang.', 'Its photos and videos will be gone too.'), options: [{ id: 'y', label: t('Padam terus', 'Delete for good') }] })) eraseEntry(id).catch(fail); }}><Trash2 size={20} /> {t('Padam terus', 'Delete for good')}</button>
      </Sheet>
    </div>
  );
}
