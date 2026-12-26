import { ArchiveRestore, CloudUpload, Plus, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { ageOn } from '../lib/age';
import { backupNow, choosePlace, isLate, readAuto, setAuto, useAuto } from '../lib/auto';
import { bytes, clock, dayKey, longDate } from '../lib/dates';
import { amount, t } from '../lib/lang';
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
    <Group title={t('Backup automatik', 'Automatic backup')}>
      <div style={{ padding: '12px 4px 14px', display: 'grid', gap: 12 }}>
        <p className="small soft">{t('App buat backup sendiri setiap minggu. Pilih Google Drive supaya jurnal selamat walaupun phone hilang atau rosak.', 'The app backs itself up every week. Choose Google Drive so your journal is safe even if your phone is lost or broken.')}</p>
        <button className="btn gold wide" onClick={() => void choosePlace().catch(fail)}><CloudUpload size={18} /> {t('Hidupkan', 'Turn on')}</button>
      </div>
    </Group>
  );
  const about = a.ok ? t(`Kali terakhir ${longDate(a.ok)}, ${clock(a.ok)}`, `Last backup ${longDate(a.ok)}, ${clock(a.ok)}`) : t('Belum ada backup yang siap', 'No finished backup yet');
  return (
    <Group title={t('Backup automatik', 'Automatic backup')}>
      <div className="option"><span className="grow"><strong>{a.place}</strong><br /><span className="small soft">{about}</span>{a.size > 0 && <><br /><span className="small soft">{amount(a.entries, 'entri', 'entry', 'entries')}, {bytes(a.size)}</span></>}</span></div>
      {!a.cloud && <p className="problem option">{t('Backup ni duduk dalam phone yang sama. Kalau phone hilang, dia hilang sekali. Tukar ke Google Drive.', 'This backup is on the same phone. If you lose the phone, you lose the backup too. Switch to Google Drive.')}</p>}
      {isLate(a) && <p className="problem option">{a.error ?? t('Backup dah lewat. Sambung Wi-Fi dan cas phone, atau tekan Backup sekarang.', 'The backup is late. Connect to Wi-Fi and charge your phone, or tap Back up now.')}</p>}
      <div className="option" style={{ display: 'block', paddingBottom: 14 }}>
        <p style={{ padding: '6px 0 10px' }}>{t('Berapa kerap', 'How often')}</p>
        <div className="often">{([[1, t('Setiap hari', 'Every day')], [7, t('Setiap minggu', 'Every week')], [30, t('Setiap bulan', 'Every month')]] as const).map(([days, name]) => <button key={days} className={'chip' + (a.days === days ? ' on' : '')} aria-pressed={a.days === days} onClick={() => set({ days, wifi: a.wifi })}>{name}</button>)}</div>
      </div>
      {a.cloud && <div className="option"><span className="grow">{t('Tunggu Wi-Fi', 'Wait for Wi-Fi')}<br /><span className="small soft">{t('Jimat data, sebab video besar', 'Saves data, since videos are big')}</span></span><Switch label={t('Tunggu Wi-Fi', 'Wait for Wi-Fi')} on={a.wifi} set={(wifi) => set({ days: a.days, wifi })} /></div>}
      <button className="option" onClick={() => void backupNow().catch(fail)}><CloudUpload size={19} /> {t('Backup sekarang', 'Back up now')}</button>
      <button className="option" onClick={() => void choosePlace().catch(fail)}><ArchiveRestore size={19} /> {t('Tukar tempat simpan', 'Change where it\'s saved')}</button>
      <button className="option" onClick={async () => { if (await ask({ title: t('Matikan backup automatik?', 'Turn off automatic backup?'), text: t('Fail backup yang dah ada tak dipadam.', 'Your existing backup file won\'t be deleted.'), options: [{ id: 'off', label: t('Matikan', 'Turn off'), strong: true }] })) set({ off: true }); }}><X size={19} /> {t('Matikan', 'Turn off')}</button>
      <p className="small soft option">{t('Fail tu tak berkunci, jadi jangan kongsi dengan orang lain. Dalam phone baru, pasang app, tekan Import dan pilih fail tu.', 'The file isn\'t locked, so don\'t share it with anyone. On a new phone, install the app, tap Import and choose that file.')}</p>
    </Group>
  );
}

export function Family() {
  const kids = useApp((x) => x.settings.kids) ?? [];
  const put = (list: typeof kids) => void saveSettings({ kids: list }).catch(fail);
  const edit = (id: string, p: Partial<(typeof kids)[number]>) => put(kids.map((k) => (k.id === id ? { ...k, ...p } : k)));
  return (
    <Group title={t('Keluarga', 'Family')}>
      <p className="small soft option">{t('Umur semua orang keluar dekat Rak.', 'Everyone\'s age shows on the Shelf.')}</p>
      {kids.map((k) => {
        const age = ageOn(k.birth, Date.now());
        return (
          <div key={k.id} className="option" style={{ display: 'block' }}>
            <div className="kid">
              <input className="field" placeholder={t('Nama', 'Name')} aria-label={t('Nama', 'Name')} maxLength={24} defaultValue={k.name} onChange={(e) => edit(k.id, { name: e.target.value.trim() })} />
              <button className="icon" aria-label={t(`Buang ${k.name || t('orang', 'person')}`, `Remove ${k.name || t('orang', 'person')}`)} onClick={() => put(kids.filter((x) => x.id !== k.id))}><X size={18} /></button>
            </div>
            <label className="row" style={{ minHeight: 48 }}><span className="grow">{t('Tarikh lahir', 'Date of birth')}</span><input type="date" style={{ width: 150 }} max={dayKey(Date.now())} value={k.birth} onChange={(e) => edit(k.id, { birth: e.target.value })} /></label>
            {age && <p className="small soft" style={{ paddingBottom: 6 }}>{t('Sekarang', 'Now')} {age}</p>}
          </div>
        );
      })}
      <button className="option" onClick={() => put([...kids, { id: newId(), name: '', birth: '' }])}><Plus size={19} /> {t('Tambah orang', 'Add a person')}</button>
    </Group>
  );
}
