import { dayKey } from './dates';
import { native } from './native';
import { answered, question, unanswered } from './prompts';
import { live, useApp } from './store';

/** Keeps the home screen widget on the same question as the app, and on photos that still exist. */
export function feedWidget() {
  let timer = 0;
  let last: unknown[] = [];
  const send = () => {
    const { settings: s, entries } = useApp.getState();
    if (!s.asked) return;
    const q = (turn: number) => question(turn, s.myPrompts, s.packsOff);
    const next = unanswered(s.asked.turn + 1, answered(live(entries)), s.myPrompts, s.packsOff);
    void native.setWidget({ day: s.asked.day || dayKey(Date.now()), today: q(s.asked.turn), next: q(next), photos: !s.pin || !!s.widgetPhotos }).catch(() => {});
  };
  return useApp.subscribe((st) => {
    if (!st.ready) return;
    const { asked, myPrompts, packsOff, pin, widgetPhotos } = st.settings;
    const now = [st.entries, asked, myPrompts, packsOff, !pin, widgetPhotos];
    if (now.every((x, i) => x === last[i]) && last.length) return;
    last = now;
    clearTimeout(timer);
    timer = window.setTimeout(send, 700);
  });
}
