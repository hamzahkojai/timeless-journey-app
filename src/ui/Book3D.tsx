import { Maximize2, Minimize2, Shuffle, Sticker } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { closedBox, landing, onLeft, pageWidth, shape, turned } from '../lib/bend';
import { Binder, SPARE } from '../lib/binder';
import { longDate } from '../lib/dates';
import { MINE, mineRef } from '../lib/deco';
import { flight, within } from '../lib/flight';
import { moves } from '../lib/gifs';
import { t } from '../lib/lang';
import { drawCover, drawPage, type Live, type Side, type Size } from '../lib/leafart';
import { skinOf } from '../lib/skins';
import { saveEntry, useApp } from '../lib/store';
import { strapOn, unstrap } from '../lib/strap';
import type { Book, Entry } from '../lib/types';
import { DecoSheet } from './DecoSheet';
import { useLayer } from './kit';
import { Strap, Stuck } from './pieces';

type Props = { list: Entry[]; book: Book; open: (e: Entry) => void; /** The phone can't draw it. */ fail: () => void };

/** The book as a ring binder: one entry on each spread, with pages that bend under the finger. */
export function Book3D(p: Props) {
  const [big, setBig] = useState(false);
  const [at, setAt] = useState(-1);
  useLayer(() => setBig(false), big);
  const [picking, setPicking] = useState(false);
  const fail = (x: unknown) => console.warn(x);
  const none = p.book.deco?.much === 0;
  const e = p.list[Math.max(0, at)];
  const foot = (seek: (to: number, held: boolean) => void) => (
    <div className="fanfoot">
      <div className="row" style={{ gap: 14 }}>
        <input
          type="range" className="seek grow" min={-1} max={p.list.length - 1} value={at} aria-label={t('Pilih muka surat', 'Choose a page')} style={{ '--at': `${((at + 1) / p.list.length) * 100}%` } as CSSProperties}
          onChange={(x) => seek(+x.target.value, true)} onPointerUp={() => seek(at, false)} onPointerCancel={() => seek(at, false)} onTouchEnd={() => seek(at, false)} onKeyUp={() => seek(at, false)} onBlur={() => seek(at, false)}
        />
        {!big && at >= 0 && e && !none && <button className="icon filled" onClick={() => saveEntry({ ...e, deco: (e.deco ?? 0) + 1 }).catch(fail)} aria-label={t('Tukar stiker muka ni', 'Change the stickers on this page')}><Shuffle size={20} /></button>}
        {!big && <button className="icon filled" onClick={() => setPicking(true)} aria-label={t('Pilih stiker buku', 'Choose the book\'s stickers')}><Sticker size={20} /></button>}
        <button className="icon filled" onClick={() => setBig(!big)} aria-label={big ? t('Kecilkan buku', 'Make the book smaller') : t('Buka buku penuh skrin', 'Open the book full screen')}>{big ? <Minimize2 size={20} /> : <Maximize2 size={20} />}</button>
      </div>
      <div className="row small soft"><span className="grow cut">{at < 0 ? p.book.name : e && longDate(e.at)}</span><span>{at < 0 ? t('Tap untuk buka', 'Tap to open') : t(`Muka ${at + 1} daripada ${p.list.length}`, `Page ${at + 1} of ${p.list.length}`)}</span></div>
    </div>
  );
  return <div className={big ? 'binder big' : 'binder'}><Spread key={String(big)} {...p} start={big || at >= 0 ? at : undefined} setAt={setAt} foot={foot} /><DecoSheet open={picking} close={() => setPicking(false)} book={p.book} /></div>;
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function Spread({ list, book, open, fail, start, setAt, foot }: Props & { start?: number; setAt: (n: number) => void; foot: (seek: (to: number, held: boolean) => void) => ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const close = () => setShut((n) => n + 1);
  // Stickers that move lie over the open page while the book is at rest.
  const [alive, setAlive] = useState<Alive>();
  const over = useRef<HTMLDivElement>(null);
  const show = (on: boolean) => { if (over.current) over.current.style.visibility = on ? 'visible' : 'hidden'; };
  const latest = useRef({ list, book, setAt, fail, close, setAlive, show });
  latest.current = { list, book, setAt, fail, close, setAlive, show };
  const motor = useRef<Motor>(undefined);
  const drag = useRef<{ x: number; y: number; now: number; from: number; last: number; time: number; speed: number; moved: boolean; id: number }>(undefined);
  const [round, setRound] = useState(0);
  // The elastic goes on when the book is closed, and comes off before it opens. Each closing counts one further.
  const [shut, setShut] = useState(0);
  const strap = useRef<HTMLDivElement>(null);
  const undoing = useRef<Promise<void>>(undefined);
  const undo = (ms: number) => {
    if (!strap.current) return Promise.resolve();
    return (undoing.current ??= unstrap(strap.current.firstElementChild, ms).then(() => {
      undoing.current = undefined;
      setShut(0);
      if (motor.current) motor.current.shut = false;
    }));
  };
  useEffect(() => {
    if (!alive) return;
    let old = false;
    // The still ones leave the page once these can be seen.
    void within(Promise.all([...over.current!.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))), 4000).then(() => { if (!old) motor.current?.live(alive.key); });
    return () => { old = true; };
  }, [alive]);
  useLayoutEffect(() => { if (shut) void strapOn(strap.current?.firstElementChild); }, [shut]);
  const spot = () => { const c = canvas.current!, b = closedBox(c.offsetWidth, c.offsetHeight); return { left: c.offsetLeft + b.x, top: c.offsetTop + b.y, width: b.w, height: b.h }; };

  useEffect(() => {
    let m: Motor | undefined;
    const el = canvas.current!;
    const from = flight(), fresh = start == null && !round;
    let gone = false;
    const begin = () => {
      try { m = new Motor(el, latest, motor.current?.goal ?? start ?? -1); } catch (e) { console.warn(e); from?.show(); fail(); return; }
      const own = motor.current = m;
      own.been = !fresh;
      if (!fresh) { el.style.opacity = '1'; return; }
      // The book shows itself once it is drawn, exactly where the one from the shelf landed, and opens.
      void Promise.all([from?.landed, within(own.ready, 1600)]).then(() => {
        if (gone) return;
        el.style.opacity = '1';
        own.quiet = true;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          from?.show();
          void within(from?.loose ?? Promise.resolve(), 1500).then(() => setTimeout(() => { if (!gone && own.now < 0 && own.goal < 0) own.go(0, 0, true); }, 60));
        }));
      });
    };
    // Setting up takes a moment, so the flight gets going first.
    const wait = fresh && from ? setTimeout(begin, 60) : 0;
    if (!wait) begin();
    const lost = (x: Event) => { x.preventDefault(); m?.free(); };
    const again = () => setRound((n) => n + 1);
    el.addEventListener('webglcontextlost', lost);
    el.addEventListener('webglcontextrestored', again);
    return () => { gone = true; clearTimeout(wait); if (fresh) from?.show(); el.removeEventListener('webglcontextlost', lost); el.removeEventListener('webglcontextrestored', again); m?.free(); };
  }, [round]);

  const mine = useApp((s) => s.settings.myStickers);
  const ids = list.map((e) => e.id).join();
  const seen = useRef(ids);
  useEffect(() => {
    if (seen.current !== ids) { seen.current = ids; setShut(0); motor.current?.jump(0); } else motor.current?.wake();
  }, [ids, list, book, mine]);

  /** Along the book, also when it lies on its side. */
  const along = (e: PointerEvent) => {
    const el = canvas.current!, r = el.getBoundingClientRect();
    const side = Math.abs(r.width - el.offsetWidth) > 2;
    return side ? { x: e.clientY - r.top, y: r.right - e.clientX } : { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const page = () => canvas.current!.offsetWidth * 0.62;

  return (
    <>
      <canvas
        ref={canvas} key={round} role="img" aria-label={t('Buku. Leret untuk selak, tap untuk buka entri.', 'Book. Swipe to turn the page, tap to open an entry.')}
        onPointerDown={(e) => {
          const m = motor.current;
          if (!m || drag.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = along(e);
          drag.current = { ...p, now: m.now, from: Math.round(m.goal), last: m.now, time: e.timeStamp, speed: 0, moved: false, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const d = drag.current, m = motor.current;
          if (!d || !m || d.id !== e.pointerId) return;
          const p = along(e), dx = p.x - d.x;
          if (!d.moved && Math.abs(dx) < 7) return;
          if (!d.moved) { d.moved = true; d.x = p.x; void undo(280); return; }
          const now = Math.max(-1, Math.min(latest.current.list.length - 1, d.now - dx / page()));
          const dt = Math.max(1, e.timeStamp - d.time) / 1000;
          d.speed = d.speed * 0.6 + ((now - d.last) / dt) * 0.4;
          d.last = now;
          d.time = e.timeStamp;
          m.hold(now);
        }}
        onPointerUp={(e) => {
          const d = drag.current, m = motor.current;
          drag.current = undefined;
          if (!d || !m) return;
          if (d.moved) return m.go(landing(d.from, m.now, e.timeStamp - d.time > 90 ? 0 : d.speed, list.length - 1), d.speed);
          if (d.from < 0) return void undo(460).then(() => m.go(0));
          const p = along(e), x = p.x / canvas.current!.offsetWidth;
          // The outer edges turn the page; the rest opens the entry.
          if (x > 0.86 && d.from < list.length - 1) return m.go(d.from + 1);
          if (x < 0.14) return m.go(d.from - 1);
          const entry = list[d.from];
          if (entry) open(entry);
        }}
        onPointerCancel={() => { const d = drag.current; drag.current = undefined; if (d) motor.current?.go(d.from); }}
      />
      {alive && <div className="alive" ref={over} key={alive.key} style={{ visibility: 'hidden', left: alive.x, top: alive.y, width: alive.w, height: alive.h, transform: `translate(-50%, -50%) rotate(${alive.deg}deg)` }}><Stuck items={alive.items} /></div>}
      {!!shut && canvas.current && <div className="shut" ref={strap} key={shut} style={spot()}><Strap cover={book.cover} loose /></div>}
      {foot((to, held) => { if (to >= 0) void undo(280); motor.current?.seek(to, held); })}
    </>
  );
}

/** Moving stickers, at their place on the screen. */
type Alive = Live & { key: string };
type Latest = { current: Pick<Props, 'list' | 'book' | 'fail'> & { setAt: (n: number) => void; close: () => void; setAlive: (a?: Alive) => void; show: (on: boolean) => void } };
/** A page without its moving stickers. */
const BARE = 'bare:';
const leafOf = (key: string) => parseInt(key.replace(BARE, ''));

/** Moves the book, and draws pages before they are needed. It rests when nothing moves. */
class Motor {
  now: number;
  goal: number;
  private speed = 0;
  private fan = 1;
  private curl = 0.9;
  private way = 1;
  private held = false;
  private seeking = false;
  private frame = 0;
  private time = 0;
  private binder!: Binder;
  private size!: Size;
  private busy = false;
  private dead = false;
  private look: ResizeObserver;
  private told = NaN;
  private slow = false;
  /** It has been open, so closing it puts the elastic on. */
  been = false;
  /** It lies closed, with the elastic on. */
  shut = false;
  /** Draws no more pages until it opens, so that nothing gets in the way of what moves. */
  quiet = false;
  /** The moving stickers of pages that were drawn without them, and the page that has them over it now. */
  private lives = new Map<string, Live>();
  private given = '';
  private loaded = '';
  private bare = '';
  private tell!: () => void;
  /** The cover and the first two pages are drawn. */
  ready = new Promise<void>((ok) => { this.tell = ok; });

  constructor(private canvas: HTMLCanvasElement, private data: Latest, start: number) {
    this.now = this.goal = start;
    this.fit();
    this.look = new ResizeObserver(() => { if (this.fit()) this.wake(); });
    this.look.observe(canvas);
    this.wake();
  }

  private get last() { return this.data.current.list.length - 1; }

  private fit() {
    const w = this.canvas.offsetWidth, h = this.canvas.offsetHeight;
    if (!w || !h) return false;
    this.still();
    this.given = this.loaded = '';
    const dots = Math.min(devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(w * dots);
    this.canvas.height = Math.round(h * dots);
    const tall = shape(w, h), page = pageWidth(w, h, tall).open;
    if (!this.binder || Math.abs(tall - this.size.h / 1000) > 0.04) {
      const bind = skinOf(this.data.current.book.cover.style)?.bind;
      this.size = { holes: bind?.holes, h: Math.round(tall * 1000), px: Math.min(1000, Math.max(480, Math.round(page * dots * 1.1))), unit: 1000 / page };
      if (this.binder) this.binder.shape(tall);
      else this.binder = new Binder(this.canvas, tall, this.data.current.book.cover.color, bind);
    }
    return true;
  }

  /** The moving stickers are ready, so the page underneath goes without. */
  live(key: string) {
    if (this.dead || key !== this.given) return;
    this.loaded = key;
    this.wake();
  }
  private still() {
    if (!this.bare) return;
    this.bare = '';
    this.data.current.show(false);
  }
  /** Hands over the moving stickers of the page that lies open. */
  private give(settled: boolean) {
    const key = settled && this.now >= 0 ? BARE + this.key(this.now, 'left') : '', l = this.lives.get(key);
    if (!l || !this.binder.has(key)) { this.still(); return; }
    if (this.given !== key) {
      this.still();
      this.given = key;
      const { offsetLeft, offsetTop, offsetWidth: w, offsetHeight: h } = this.canvas, p = onLeft(w, h, this.size.h / 1000, l.x, l.y);
      this.data.current.setAlive({ ...l, key, x: offsetLeft + p.x, y: offsetTop + p.y, w: l.w * p.k, h: l.h * p.k });
    } else if (this.loaded === key && this.bare !== key) {
      this.bare = key;
      this.data.current.show(true);
    }
  }

  go(to: number, speed = this.speed, slow = false) {
    this.held = this.seeking = this.quiet = false;
    this.slow = slow;
    this.goal = Math.max(-1, Math.min(this.last, to));
    if (this.goal !== this.now) this.way = Math.sign(this.goal - this.now);
    this.speed = Math.max(-9, Math.min(9, speed));
    if (still()) { this.now = this.goal; this.speed = 0; }
    this.wake();
  }
  hold(now: number) {
    this.held = true;
    if (Math.abs(now - this.now) > 0.002) this.way = Math.sign(now - this.now);
    this.now = this.goal = now;
    this.wake();
  }
  /** Follows the slider, with a few leaves in the air while it is held. */
  seek(to: number, held: boolean) {
    this.seeking = held && !still();
    if (to !== this.goal) this.way = Math.sign(to - this.now) || 1;
    this.goal = to;
    if (still()) this.now = to;
    this.wake();
  }
  jump(to: number) {
    this.now = this.goal = Math.min(to, this.last);
    this.speed = 0;
    this.wake();
  }
  wake() {
    if (this.frame || this.dead) return;
    this.time = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (t: number) => {
    this.frame = 0;
    if (this.dead) return;
    const dt = this.time ? Math.min(0.034, (t - this.time) / 1000) : 1 / 60;
    this.time = t;
    if (!this.held) {
      // A spring without a bounce, like paper that falls into place.
      const far = Math.abs(this.goal - this.now), k = this.slow ? 19 : this.seeking ? 90 : far > 1.2 ? 26 : 42;
      this.speed += (k * (this.goal - this.now) - 2 * Math.sqrt(k) * this.speed) * dt;
      this.now += this.speed * dt;
      if (far < 0.0015 && Math.abs(this.speed) < 0.02) { this.now = this.goal; this.speed = 0; this.slow = false; }
    }
    const fan = this.seeking ? 4.2 : !this.held && Math.abs(this.goal - this.now) > 1.2 ? 2.4 : 1;
    const calm = 1 - Math.exp(-dt * 7);
    this.fan += (fan - this.fan) * calm;
    if (Math.abs(fan - this.fan) < 0.003) this.fan = fan;
    this.curl += (this.way * 0.95 - this.curl) * (1 - Math.exp(-dt * 9));
    const settled = this.now === this.goal && this.fan === fan && !this.held;

    this.feed(settled);
    this.give(settled);
    this.binder.draw({ now: this.now, fan: this.fan, curl: this.curl }, this.last, (j) => this.shown(j, 'right'), (j) => this.shown(j, 'left'));
    const at = Math.max(-1, Math.min(this.last, this.seeking ? this.goal : Math.round(this.now)));
    if (at !== this.told) { this.told = at; this.data.current.setAt(at); }
    if (this.now > -0.4) this.been = true;
    const shut = settled && this.now === -1 && this.been;
    if (shut !== this.shut) { this.shut = shut; if (shut) this.data.current.close(); }
    if (!settled) this.frame = requestAnimationFrame(this.tick);
  };

  /** The entry on one side of leaf `j`. */
  private entry(j: number, side: Side) { return this.data.current.list[side === 'right' ? j - 1 : j]; }
  private key(j: number, side: Side) {
    const e = this.entry(j, side);
    return e ? `${j}:${side}:${e.id}:${e.updatedAt}:${this.style()}` : side === 'right' ? 'blank:front' : 'blank:back';
  }

  /** Which stickers the pages were drawn with. */
  private style() {
    const d = this.data.current.book.deco;
    return `${d?.much ?? ''},${d?.themes ?? ''},${d?.themes?.includes(MINE) ? useApp.getState().settings.myStickers.map(mineRef) : ''}`;
  }
  /** What to show of a page: until its new look is drawn, the one it had. */
  private shown(j: number, side: Side) {
    const key = this.key(j, side);
    if (this.bare === BARE + key) return this.bare;
    if (this.binder.has(key)) return key;
    const id = this.entry(j, side)?.id;
    return (id && this.binder.keys().reverse().find((k) => k.startsWith(`${j}:${side}:${id}:`))) || key;
  }

  /** Draws one missing page at a time, the nearest first, and lets go of the farthest. */
  private feed(settled: boolean) {
    if (this.busy || this.quiet) return;
    const { book, list } = this.data.current;
    const want: [string, () => Promise<HTMLCanvasElement>][] = [
      ['blank:front', () => drawPage(undefined, 'right', this.size, 0)], ['blank:back', () => drawPage(undefined, 'left', this.size, 0)],
      [`cover`, () => drawCover(book, this.size)], ['board', () => drawCover({ name: '', cover: { color: book.cover.color, pattern: 'plain', items: [] } }, { ...this.size, px: 300 })],
    ];
    const near = Math.max(0, Math.round(this.goal)), reachOut = settled ? 2 : 1;
    const leaves = [near + 1, near];
    for (let n = 1; n <= reachOut; n++) leaves.push(...(this.way > 0 ? [near + 1 + n, near - n] : [near - n, near + 1 + n]));
    // Leaves that are standing up right now come before those that only might be needed.
    for (let j = Math.max(0, Math.floor(this.now - 3)); j < this.now + 5; j++) { const t = turned(j, this.now, this.fan); if (t > 0 && t < 1) leaves.push(j); }
    for (const j of leaves) {
      if (j < 0 || j > this.last + 1 + SPARE) continue;
      for (const side of (j === near + 1 ? ['right', 'left'] : ['left', 'right']) as Side[]) {
        const e = this.entry(j, side);
        if (e) want.push([this.key(j, side), () => drawPage(e, side, this.size, j, book.deco)]);
      }
    }
    const e = list[near];
    if (settled && this.now >= 0 && e?.stickers.some(moves) && !still()) {
      const key = BARE + this.key(near, 'left');
      want.push([key, () => drawPage(e, 'left', this.size, near, book.deco, (l) => this.lives.set(key, l))]);
    }
    if (['cover', this.key(1, 'right'), this.key(0, 'left')].every((k) => this.binder.has(k))) this.tell();
    const next = want.find(([k]) => !this.binder.has(k));
    const keep = new Set(want.map(([k]) => k));
    const extra = this.binder.keys().filter((k) => !keep.has(k)).sort((a, b) => Math.abs(leafOf(b) - near) - Math.abs(leafOf(a) - near));
    while (extra.length && this.binder.keys().length > 20) this.binder.drop(extra.shift()!);
    if (!next) return;
    this.busy = true;
    const size = this.size;
    void document.fonts.load('500 40px Caveat').catch(() => {}).then(next[1]).then((c) => {
      if (this.dead || size !== this.size) return;
      this.binder.keep(next[0], c);
      // Its older look has done its work.
      const [n, side, id] = next[0].split(':');
      if (id) for (const k of this.binder.keys()) if (k !== next[0] && k.startsWith(`${n}:${side}:${id}:`)) this.binder.drop(k);
    }, (e) => { if (!this.dead) { console.warn(e); this.data.current.fail(); } }).finally(() => { this.busy = false; this.wake(); });
  }

  free() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.frame);
    this.look.disconnect();
    this.binder.free();
  }
}
