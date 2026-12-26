import { create } from 'zustand';
import { ask } from '../ui/kit';
import { amount, t } from './lang';
import { native, type AutoBackup } from './native';
import { outside } from './start';
import { open, toast, useApp } from './store';

export const useAuto = create<{ auto?: AutoBackup }>(() => ({}));
const keep = (auto: AutoBackup) => useAuto.setState({ auto });

export const readAuto = async () => keep(await native.autoBackup());

const busy = async (job: () => Promise<Partial<AutoBackup>>) => {
  useApp.setState({ busy: { text: t('Menyediakan backup', 'Preparing backup') } });
  const r = await outside(job);
  useApp.setState({ busy: undefined });
  // Whatever happened, the phone knows how things stand now.
  await readAuto();
  if (r?.error) toast(t('Backup tak menjadi. Sebabnya ada di bawah.', 'The backup didn\'t work. The reason is below.'));
  else if (r?.ok) toast(t(`Backup siap dan dah disemak: ${r.entries} entri.`, `Backup done and checked: ${amount(r.entries ?? 0, '', 'entry', 'entries')}.`));
};

export async function choosePlace() {
  const go = await ask({
    title: t('Pilih Google Drive', 'Choose Google Drive'),
    text: t('Dalam skrin lepas ni, tekan ☰ di atas kiri, pilih Drive, kemudian tekan Simpan. Lepas tu app tulis semula fail yang sama setiap kali backup.', 'On the next screen, tap ☰ at the top left, choose Drive, then tap Save. After that, the app updates the same file with every backup.'),
    options: [{ id: 'go', label: t('Teruskan', 'Continue'), strong: true }],
  });
  if (go) await busy(() => native.chooseAutoBackup());
}
export const backupNow = () => busy(() => native.autoBackupNow());
export const setAuto = async (o: { off: true } | { days: number; wifi: boolean }) => keep(await native.setAutoBackup(o));

/** A backup that stopped working must not be found out on the day it is needed. */
export const isLate = (a: AutoBackup, now = Date.now()) => a.on && (!!a.error || now - a.ok > (a.days + 5) * 864e5);

export async function checkBackup() {
  await readAuto();
  if (isLate(useAuto.getState().auto!)) toast(t('Backup automatik dah lama tak menjadi.', 'Automatic backup hasn\'t worked for a while.'), { label: t('Tengok', 'View'), run: () => open({ name: 'settings' }) });
}
