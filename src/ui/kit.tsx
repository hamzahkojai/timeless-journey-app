import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { t } from '../lib/lang';
import { addLayer, hideToast, useApp } from '../lib/store';

/** Gives the back button something to do first, as long as `on`. */
export function useLayer(close: () => void, on = true) {
  const fn = useRef(close);
  fn.current = close;
  useEffect(() => (on ? addLayer(() => fn.current()) : undefined), [on]);
}

/** Covers the strip under the phone's clock once the page has scrolled past `after`, so words don't run through it. */
export function useShade(after: number) {
  const [on, setOn] = useState(false);
  return {
    shade: <div className={'topshade' + (on ? ' on' : '')} aria-hidden="true" />,
    onScroll: (e: { currentTarget: HTMLElement }) => setOn(e.currentTarget.scrollTop > after),
  };
}

const spring = { type: 'spring', stiffness: 380, damping: 38 } as const;

function SheetBody({ close, children, title }: { close: () => void; children: ReactNode; title?: string }) {
  useLayer(close);
  // An older message would lie over the buttons.
  useEffect(hideToast, []);
  const drag = useDragControls();
  return (
    <>
      <motion.div className="shade" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div
        className="sheet" role="dialog" aria-label={title}
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={spring}
        drag="y" dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.8 }}
        onDragEnd={(_, i) => (i.offset.y > 110 || i.velocity.y > 600) && close()}
      >
        <div className="grip" onPointerDown={(e) => drag.start(e)} />
        {title && <h2 style={{ paddingBottom: 14 }}>{title}</h2>}
        <div className="in">{children}</div>
      </motion.div>
    </>
  );
}
export const Sheet = ({ open, close, children, title }: { open: boolean; close: () => void; children: ReactNode; title?: string }) => (
  <AnimatePresence>{open && <SheetBody close={close} title={title}>{children}</SheetBody>}</AnimatePresence>
);

// ---------- Questions ----------

interface Ask {
  title: string;
  text?: string;
  options: { id: string; label: string; strong?: boolean }[];
  input?: string;
  done: (id?: string) => void;
}
const useAsk = create<{ ask?: Ask }>(() => ({}));
const settle = (a: Ask, v?: string) => {
  useAsk.setState({ ask: undefined });
  a.done(v);
};
/** Resolves with the chosen option, or undefined when the question is dismissed. */
export const ask = (q: Omit<Ask, 'done' | 'input'>) => new Promise<string | undefined>((done) => useAsk.setState({ ask: { ...q, done } }));
export const askText = (title: string, start = '') =>
  new Promise<string | undefined>((done) => useAsk.setState({ ask: { title, input: start, options: [{ id: 'ok', label: t('Simpan', 'Save'), strong: true }], done } }));

function Question({ a }: { a: Ask }) {
  const [v, setV] = useState(a.input ?? '');
  useLayer(() => settle(a));
  return (
    <>
      <motion.div className="shade" style={{ zIndex: 30 }} onClick={() => settle(a)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.form
        className="dialog" role="alertdialog" aria-label={a.title}
        onSubmit={(e) => {
          e.preventDefault();
          if (a.input !== undefined && v.trim()) settle(a, v.trim());
        }}
        initial={{ opacity: 0, scale: 0.9, y: '-46%' }} animate={{ opacity: 1, scale: 1, y: '-50%' }} exit={{ opacity: 0, scale: 0.95, y: '-50%' }} transition={spring}
      >
        <h2>{a.title}</h2>
        {a.text && <p className="soft">{a.text}</p>}
        {a.input !== undefined && <input className="field" autoFocus value={v} maxLength={60} onChange={(e) => setV(e.target.value)} aria-label={a.title} />}
        {a.options.map((o) => (
          <button key={o.id} type={a.input !== undefined ? 'submit' : 'button'} className={'btn wide' + (o.strong ? ' gold' : '')} onClick={a.input !== undefined ? undefined : () => settle(a, o.id)}>
            {o.label}
          </button>
        ))}
        <button type="button" className="soft" style={{ textAlign: 'center', minHeight: 40 }} onClick={() => settle(a)}>{t('Batal', 'Cancel')}</button>
      </motion.form>
    </>
  );
}

export function Overlays() {
  const q = useAsk((s) => s.ask);
  const toast = useApp((s) => s.toast);
  const busy = useApp((s) => s.busy);
  return (
    <>
      <AnimatePresence>{q && <Question a={q} key={q.title} />}</AnimatePresence>
      <AnimatePresence>
        {busy && (
          <motion.div className="busy" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Loop size={110} />
            <strong>{busy.text}</strong>
            {!!busy.total && <div className="meter"><i style={{ width: `${Math.min(100, ((busy.done ?? 0) / busy.total) * 100)}%` }} /></div>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} className="toast" role="status" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} transition={spring}>
            <span className="grow">{toast.text}</span>
            {toast.action && (
              <button onClick={() => { toast.action!.run(); hideToast(); }}>{toast.action.label}</button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** The ribbon from the logo, going round for ever. */
export const Loop = ({ size = 64 }: { size?: number }) => (
  <svg viewBox="0 0 120 60" width={size} height={size / 2} aria-hidden="true">
    <defs>
      <linearGradient id="ribbon"><stop stopColor="#4c80c4" /><stop offset=".55" stopColor="#d9775a" /><stop offset="1" stopColor="#f2c979" /></linearGradient>
    </defs>
    <path d="M60 30C46 8 14 8 14 30s32 22 46 0 46-22 46 0-32 22-46 0Z" fill="none" stroke="#ffffff1c" strokeWidth="9" />
    <motion.path
      d="M60 30C46 8 14 8 14 30s32 22 46 0 46-22 46 0-32 22-46 0Z" fill="none" stroke="url(#ribbon)" strokeWidth="9" strokeLinecap="round" pathLength={1} strokeDasharray="0.4 0.6"
      animate={{ strokeDashoffset: [0, -1] }} transition={{ duration: 1.7, repeat: Infinity, ease: 'linear' }}
    />
  </svg>
);

export const Switch = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
  <button role="switch" aria-checked={on} aria-label={label} className={'switch' + (on ? ' on' : '')} onClick={() => set(!on)}>
    <motion.i layout transition={spring} />
  </button>
);
