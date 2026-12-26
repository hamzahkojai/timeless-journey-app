import { ArchiveRestore, CloudUpload, Plus, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { ageOn } from '../lib/age';
import { backupNow, choosePlace, isLate, readAuto, setAuto, useAuto } from '../lib/auto';
import { bytes, clock, dayKey, longDate } from '../lib/dates';
import { newId } from '../lib/native';
import { fail, saveSettings, useApp } from '../lib/store';
import { ask, Switch } from '../ui/kit';

export const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section style={{ paddingTop: 26 }}><h3 style={{ paddingBottom: 10 }}>{title}</h3><div className="card" style={{ padding: '4px 16px' }}>{children}</div></section>
);

/** The backup that makes itself: where it goes, how often, and whether the last one worked. */
export function Auto() {
  const a = useAuto((x) => x.auto);
  useEffect(() => void readAuto().catch(() => {}), []);
  if (!a) return null;
  const set = (o: Parameters<typeof setAuto>[0]) => void setAuto(o).catch(fail);
  if (!a.on) return (
    <Group title="Backup automatik">
      <div style={{ padding: '12px 4px 14px', display: 'grid', gap: 12 }}>
        <p className="small soft">App buat backup sendiri setiap minggu. Pilih Google Drive supaya jurnal selamat walaupun phone hilang atau rosak.</p>
        <button className="btn gold wide" onClick={() => void choosePlace().catch(fail)}><CloudUpload size={18} /> Hidupkan</button>
      </div>
    </Group>
  );
  const about = a.ok ? `Kali terakhir ${longDate(a.ok)}, ${clock(a.ok)}` : 'Belum ada backup yang siap';
  return (
    <Group title="Backup automatik">
      <div className="option"><span className="grow"><strong>{a.place}</strong><br /><span className="small soft">{about}</span>{a.size > 0 && <><br /><span className="small soft">{a.entries} entri, {bytes(a.size)}</span></>}</span></div>
      {!a.cloud && <p className="problem option">Backup ni duduk dalam phone yang sama. Kalau phone hilang, dia hilang sekali. Tukar ke Google Drive.</p>}
      {isLate(a) && <p className="problem option">{a.error ?? 'Backup dah lewat. Sambung Wi-Fi dan cas phone, atau tekan Backup sekarang.'}</p>}
      <div className="option" style={{ display: 'block', paddingBottom: 14 }}>
        <p style={{ padding: '6px 0 10px' }}>Berapa kerap</p>
        <div className="often">{([[1, 'Setiap hari'], [7, 'Setiap minggu'], [30, 'Setiap bulan']] as const).map(([days, name]) => <button key={days} className={'chip' + (a.days === days ? ' on' : '')} aria-pressed={a.days === days} onClick={() => set({ days, wifi: a.wifi })}>{name}</button>)}</div>
      </div>
      {a.cloud && <div className="option"><span className="grow">Tunggu Wi-Fi<br /><span className="small soft">Jimat data, sebab video besar</span></span><Switch label="Tunggu Wi-Fi" on={a.wifi} set={(wifi) => set({ days: a.days, wifi })} /></div>}
      <button className="option" onClick={() => void backupNow().catch(fail)}><CloudUpload size={19} /> Backup sekarang</button>
      <button className="option" onClick={() => void choosePlace().catch(fail)}><ArchiveRestore size={19} /> Tukar tempat simpan</button>
      <button className="option" onClick={async () => { if (await ask({ title: 'Matikan backup automatik?', text: 'Fail backup yang dah ada tak dipadam.', options: [{ id: 'off', label: 'Matikan', strong: true }] })) set({ off: true }); }}><X size={19} /> Matikan</button>
      <p className="small soft option">Fail tu tak berkunci, jadi jangan kongsi dengan orang lain. Dalam phone baru, pasang app, tekan Import dan pilih fail tu.</p>
    </Group>
  );
}

export function Family() {
  const kids = useApp((x) => x.settings.kids) ?? [];
  const put = (list: typeof kids) => void saveSettings({ kids: list }).catch(fail);
  const edit = (id: string, p: Partial<(typeof kids)[number]>) => put(kids.map((k) => (k.id === id ? { ...k, ...p } : k)));
  return (
    <Group title="Keluarga">
      <p className="small soft option">Umur semua orang keluar dekat Rak.</p>
      {kids.map((k) => {
        const age = ageOn(k.birth, Date.now());
        return (
          <div key={k.id} className="option" style={{ display: 'block' }}>
            <div className="kid">
              <input className="field" placeholder="Nama" aria-label="Nama" maxLength={24} defaultValue={k.name} onChange={(e) => edit(k.id, { name: e.target.value.trim() })} />
              <button className="icon" aria-label={`Buang ${k.name || 'orang'}`} onClick={() => put(kids.filter((x) => x.id !== k.id))}><X size={18} /></button>
            </div>
            <label className="row" style={{ minHeight: 48 }}><span className="grow">Tarikh lahir</span><input type="date" style={{ width: 150 }} max={dayKey(Date.now())} value={k.birth} onChange={(e) => edit(k.id, { birth: e.target.value })} /></label>
            {age && <p className="small soft" style={{ paddingBottom: 6 }}>Sekarang {age}</p>}
          </div>
        );
      })}
      <button className="option" onClick={() => put([...kids, { id: newId(), name: '', birth: '' }])}><Plus size={19} /> Tambah orang</button>
    </Group>
  );
}
