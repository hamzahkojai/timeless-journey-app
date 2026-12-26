import { ArrowLeft, ArchiveRestore, Camera, LayoutGrid, Palette, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import icon from '../assets/icon.webp';
import { useAuto } from '../lib/auto';
import { exportAll, importAll } from '../lib/backup';
import { bytes, clock, longDate } from '../lib/dates';
import { hashPin, newSalt } from '../lib/lock';
import { paletteOf } from '../lib/look';
import { native } from '../lib/native';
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
    const bits = [`${r.added} entri masuk`, r.updated && `${r.updated} dikemas kini`, r.same && `${r.same} memang dah ada`, r.missing && `${r.missing} fail media tak dijumpai dalam ZIP`].filter(Boolean);
    await ask({ title: `Import dari ${r.from} siap`, text: bits.join(', ') + '.', options: [{ id: 'ok', label: 'Okey', strong: true }] });
  };
  return (
    <div className="screen">
      <div className="bar"><button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button><h2>Tetapan</h2></div>
      <div className="scroll">
        <div className="card" style={{ padding: 18, display: 'grid', gap: 14, marginTop: 6 }}>
          <div className="row">
            <img src={icon} alt="" width={56} height={56} style={{ borderRadius: 16 }} />
            <div><h2>Backup</h2><p className="small soft">{last ? `Kali terakhir ${longDate(last)}, ${clock(last)}` : 'Belum pernah backup'}</p></div>
          </div>
          <p className="small soft">Satu fail ZIP dengan semua entri, gambar, video dan suara dalam kualiti asal. Simpan dalam Google Drive atau komputer.</p>
          <button className="btn gold wide" onClick={() => outside(exportAll)}><Upload size={18} /> Export semua</button>
          <button className="btn wide" onClick={bring}><ArchiveRestore size={18} /> Import</button>
          <p className="small soft">Boleh import ZIP dari Timeless Journey, Journey dan Day One. Entri yang dah ada tak akan berganda.</p>
        </div>

        <Auto />
        <Family />

        <Group title="Rupa">
          <label className="option"><span className="grow">Nama panggilan</span><input style={{ width: 150, textAlign: 'right' }} placeholder="Nama kau" maxLength={24} defaultValue={s.name} onBlur={(e) => put({ name: e.target.value.trim() })} /></label>
          <button className="option" onClick={() => open({ name: 'look' })}><Palette size={19} /><span className="grow">Tema, latar dan tulisan</span><span className="soft">{paletteOf(s.palette).name}</span></button>
        </Group>

        <Group title="Setiap hari">
          <div className="option"><span className="grow">Ingatkan aku menulis<br /><span className="small soft">Dengan satu soalan setiap kali</span></span><Switch label="Peringatan menulis" on={r.on} set={(on) => remind({ on })} /></div>
          {r.on && <div className="option" style={{ display: 'block', paddingBottom: 14 }}>
            <p style={{ padding: '6px 0 10px' }}>Berapa kerap</p>
            <div className="often">{[0, ...EVERY].map((n) => <button key={n} className={'chip' + ((r.every ?? 0) === n ? ' on' : '')} aria-pressed={(r.every ?? 0) === n} onClick={() => remind({ every: n })}>{n ? `${n} jam` : 'Sekali'}</button>)}</div>
          </div>}
          {r.on && !r.every && <Time label="Pukul" value={r.hour * 60 + r.minute} set={(t) => remind({ hour: Math.floor(t / 60), minute: t % 60 })} />}
          {r.on && !!r.every && <>
            <Time label="Mula pukul" value={r.from ?? FROM} set={(from) => remind({ from })} />
            <div className="option"><span className="grow">Sepanjang malam juga<br /><span className="small soft">Berbunyi masa kau tidur pun</span></span><Switch label="Sepanjang malam juga" on={!!r.allNight} set={(allNight) => remind({ allNight })} /></div>
            {!r.allNight && <Time label="Sampai pukul" value={r.until ?? UNTIL} set={(until) => remind({ until })} />}
            <div className="option" style={{ display: 'block', paddingBottom: 14 }}>
              <p className="small soft" style={{ padding: '6px 0 8px' }}>{timesOf(r).length} kali sehari</p>
              <div className="times" aria-label="Masa peringatan">{timesOf(r).map((t) => <span key={t}>{hhmm(t)}</span>)}</div>
            </div>
          </>}
          <div className="option"><span className="grow">Tambah lokasi sendiri<br /><span className="small soft">Untuk entri baru pada hari yang sama</span></span><Switch label="Tambah lokasi sendiri" on={s.autoPlace} set={async (on) => {
            if (on && !(await outside(() => native.locate({})))) return;
            put({ autoPlace: on });
          }} /></div>
        </Group>

        <Group title="Kunci">
          <div className="option"><span className="grow">Kunci dengan PIN<br /><span className="small soft">Tutup app daripada mata orang lain</span></span><Switch label="Kunci dengan PIN" on={!!s.pin} set={(on) => { if (on) { first.current = ''; setAgain(false); setPinning(true); } else put({ pin: undefined }); }} /></div>
          {s.pin && <div className="option"><span className="grow">Cap jari</span><Switch label="Cap jari" on={s.pin.finger} set={async (finger) => { if (finger && !(await outside(() => native.fingerprint()))?.ok) return toast('Cap jari tak dapat disahkan.'); put({ pin: { ...s.pin!, finger } }); }} /></div>}
        </Group>

        <Group title="Widget">
          <button className="option" onClick={() => void outside(() => native.addWidget({ kind: 'capture' }))}><Camera size={19} /><span className="grow">Tangkap atau tulis<br /><span className="small soft">Terus ke kamera, atau terus menulis</span></span></button>
          <button className="option" onClick={() => void outside(() => native.addWidget({ kind: 'memory' }))}><LayoutGrid size={19} /><span className="grow">Kenangan dan soalan<br /><span className="small soft">Gambar lama dan soalan hari ini</span></span></button>
          <p className="small soft option">Tekan satu untuk letak dekat home screen.</p>
          {s.pin && <div className="option"><span className="grow">Tunjuk gambar dalam widget<br /><span className="small soft">Orang lain boleh nampak tanpa PIN</span></span><Switch label="Tunjuk gambar dalam widget" on={!!s.widgetPhotos} set={(widgetPhotos) => put({ widgetPhotos })} /></div>}
        </Group>

        <Group title="Jurnal">
          <div className="option"><span className="grow">Entri</span><span className="soft">{live(entries).length}</span></div>
          {room && <div className="option"><span className="grow">Ruang digunakan</span><span className="soft">{bytes(room.used)}, baki {bytes(room.free)}</span></div>}
          <button className="option" onClick={() => open({ name: 'trash' })}><Trash2 size={19} /><span className="grow">Tong sampah</span><span className="soft">{dead}</span></button>
        </Group>
        <p className="small soft" style={{ paddingTop: 22 }}><strong>Versi {__VERSION__}</strong><br />Stiker: The Metropolitan Museum of Art (CC0), Fluent Emoji oleh Microsoft (MIT) dan Noto Animated Emoji oleh Google (CC BY 4.0). Carian lagu oleh iTunes. Cakap jadi tulisan: whisper.cpp (MIT) dan Malaysian Whisper oleh Mesolitica.</p>
        <p className="small soft" style={{ padding: '24px 4px 0' }}>Jurnal ni disimpan dalam telefon kau sahaja. Kalau app dibuang, isinya hilang sekali, jadi export dulu.</p>
      </div>
      <Sheet open={pinning} close={() => setPinning(false)}>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 22, paddingBottom: 8 }} className="padlock">
          <Keypad title={again ? 'Ulang PIN tu' : 'Pilih PIN 4 angka'} onFull={async (p) => {
            if (!first.current) { first.current = p; setAgain(true); return true; }
            if (p !== first.current) { first.current = ''; setAgain(false); toast('PIN tak sama. Cuba dari mula.'); return false; }
            const salt = newSalt();
            await saveSettings({ pin: { salt, hash: await hashPin(p, salt), finger: false } });
            setPinning(false);
            toast('PIN dah hidup. Jangan lupa, PIN tak boleh dipulihkan.');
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
      <div className="bar"><button className="icon" onClick={close} aria-label="Kembali"><ArrowLeft /></button><h2>Tong sampah</h2></div>
      <div className="scroll">
        <p className="soft" style={{ paddingBottom: 16 }}>{list.length ? 'Entri dipadam terus selepas 30 hari.' : 'Kosong. Entri yang dibuang akan tunggu 30 hari di sini.'}</p>
        {list.map((x) => <EntryCard key={x.id} e={x} onClick={() => setE(x.id)} />)}
      </div>
      <Sheet open={!!e} close={() => setE(undefined)} title="Entri dibuang">
        <button className="option" onClick={() => { restoreEntry(e!).then(() => toast('Entri dah kembali.')).catch(fail); setE(undefined); }}><ArchiveRestore size={20} /> Pulangkan</button>
        <button className="option" style={{ color: 'var(--danger)' }} onClick={async () => { const id = e!; setE(undefined); if (await ask({ title: 'Padam terus?', text: 'Gambar dan video di dalamnya turut hilang.', options: [{ id: 'y', label: 'Padam terus' }] })) eraseEntry(id).catch(fail); }}><Trash2 size={20} /> Padam terus</button>
      </Sheet>
    </div>
  );
}
