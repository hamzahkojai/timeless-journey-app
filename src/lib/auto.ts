import { create } from 'zustand';
import { ask } from '../ui/kit';
import { native, type AutoBackup } from './native';
import { outside } from './start';
import { open, toast, useApp } from './store';

export const useAuto = create<{ auto?: AutoBackup }>(() => ({}));
const keep = (auto: AutoBackup) => useAuto.setState({ auto });

export const readAuto = async () => keep(await native.autoBackup());

const busy = async (job: () => Promise<Partial<AutoBackup>>) => {
  useApp.setState({ busy: { text: 'Menyediakan backup' } });
  const r = await outside(job);
  useApp.setState({ busy: undefined });
  // Whatever happened, the phone knows how things stand now.
  await readAuto();
  if (r?.error) toast('Backup tak menjadi. Sebabnya ada di bawah.');
  else if (r?.ok) toast(`Backup siap dan dah disemak: ${r.entries} entri.`);
};

export async function choosePlace() {
  const go = await ask({
    title: 'Pilih Google Drive',
    text: 'Dalam skrin lepas ni, tekan ☰ di atas kiri, pilih Drive, kemudian tekan Simpan. Lepas tu app tulis semula fail yang sama setiap kali backup.',
    options: [{ id: 'go', label: 'Teruskan', strong: true }],
  });
  if (go) await busy(() => native.chooseAutoBackup());
}
export const backupNow = () => busy(() => native.autoBackupNow());
export const setAuto = async (o: { off: true } | { days: number; wifi: boolean }) => keep(await native.setAutoBackup(o));

/** A backup that stopped working must not be found out on the day it is needed. */
export const isLate = (a: AutoBackup, now = Date.now()) => a.on && (!!a.error || now - a.ok > (a.days + 5) * 864e5);

export async function checkBackup() {
  await readAuto();
  if (isLate(useAuto.getState().auto!)) toast('Backup automatik dah lama tak menjadi.', { label: 'Tengok', run: () => open({ name: 'settings' }) });
}
