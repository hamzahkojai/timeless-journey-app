import { create } from 'zustand';
import { t } from './lang';
import { message, native } from './native';
import { toast } from './store';

/** The size of the speech model's download, in bytes. */
export const VOICE = 483527216;

/** `ready` is unknown until the phone has been asked. The download goes on when its sheet is closed. */
export const useVoice = create<{ ready?: boolean; getting: boolean; done: number; online: boolean; free: boolean }>(() => ({ getting: false, done: 0, online: true, free: true }));
const { setState: set, getState: get } = useVoice;

export const readVoice = async () => {
  const now = await native.voiceFile();
  // While it runs, the events know better than what was last written down.
  const { getting, done } = get();
  set(getting || now.getting ? { ...now, getting: true, done: Math.max(now.done, done) } : now);
};

export async function getVoice(paid: boolean) {
  if (get().getting) return;
  set({ getting: true });
  const sub = await native.addListener('progress', (p) => { if (p.task === 'voice') set({ done: p.done }); });
  try {
    await native.getVoiceFile({ paid });
    toast(t('Cakap dah sedia. Cubalah.', 'Talk is ready. Give it a try.'));
  } catch (e) {
    if (message(e) !== 'stopped') toast(message(e));
  } finally {
    set({ getting: false });
    await sub.remove();
    await readVoice().catch(() => {});
  }
}
export const stopVoice = () => void native.stopVoiceFile();
