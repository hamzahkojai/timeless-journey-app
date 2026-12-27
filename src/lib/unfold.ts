import { arc, quad, type Pose, type Pt } from './arc';
import { open } from './store';

/**
 * A folder that is tapped comes forward and opens, and its pictures fly out to their places on its page.
 * Going back, they return into it. Copies do the flying and only transforms and opacity move, so it stays
 * smooth while the page is drawn underneath. Each copy ends exactly over the real picture, which then takes over.
 */
let running: (() => void) | undefined;
let tapped: { id: string; el: HTMLElement } | undefined;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function openFolder(id: string, el: HTMLElement) {
  if (tapped) return;
  if (!still()) tapped = { id, el };
  open({ name: 'folder', id });
}
/** True while the page of a tapped folder is about to be drawn: it then fades in underneath instead of sliding. */
export const unfolding = (id: string) => tapped?.id === id;

const LIFT = 250, FLY = 600, HOME = 460, HOMESTEP = 26;
const page = (id: string) => [...document.querySelectorAll<HTMLElement>('.screen[data-page]')].findLast((x) => x.dataset.page === id);

type Stack = { name: string; key: string; id?: string }[];
/** Called after each change of screen, before anything is painted. */
export function screensChanged(was: Stack, now: Stack) {
  const top = now.at(-1), gone = was.at(-1);
  if (tapped) {
    const { id, el } = tapped;
    tapped = undefined;
    const to = top?.name === 'folder' && top.id === id && page(id);
    if (to) { running?.(); unfold(el, to); }
  } else if (gone?.name === 'folder' && now.length === was.length - 1) {
    running?.();
    const from = page(gone.id!);
    // It is kept for a moment, unseen, and must not be in the way.
    if (from?.parentElement) from.parentElement.style.pointerEvents = 'none';
    if (still()) return;
    const home = [...document.querySelectorAll<HTMLElement>('.folder[data-folder]')].find((x) => x.dataset.folder === gone.id && !!x.closest('.tab') === !now.length && !x.closest('.unfold'));
    if (from && home) foldUp(home, from);
  }
}

const ease = 'cubic-bezier(.3, .7, .2, 1)';
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const frame = () => Promise.race([new Promise((ok) => requestAnimationFrame(ok)), wait(60)]);

/** The four corners of an element as they are seen, however its card leans. */
function corners(el: HTMLElement): Pt[] {
  return ['left:0;top:0', 'right:0;top:0', 'right:0;bottom:0', 'left:0;bottom:0'].map((at) => {
    const dot = document.createElement('i');
    dot.style.cssText = `position:absolute;width:0;height:0;${at}`;
    el.append(dot);
    const r = dot.getBoundingClientRect();
    dot.remove();
    return { x: r.left, y: r.top };
  });
}

const eager = (el: HTMLElement) => {
  for (const i of el.querySelectorAll('img')) { i.loading = 'eager'; i.decoding = 'sync'; }
  el.querySelectorAll('button').forEach((b) => { b.tabIndex = -1; });
  return el;
};

/** What flies of a saved thing: the picture of a link, or all of a photo or note. */
interface Thing { id: string; card: HTMLElement; pic: HTMLElement }
/** The things that can be seen on the page now, those that peek out of the folder first. */
function things(root: HTMLElement, folder: HTMLElement): Thing[] {
  const room = root.querySelector('.scroll')!.getBoundingClientRect();
  const peeks = [...folder.querySelectorAll<HTMLElement>('.peek')].map((p) => p.dataset.peek);
  const rank = (t: Thing) => { const i = peeks.indexOf(t.id); return i < 0 ? 9 : i; };
  return [...root.querySelectorAll<HTMLElement>('[data-item]')]
    .map((card) => ({ id: card.dataset.item!, card, pic: card.querySelector<HTMLElement>('.plate') ?? card }))
    .filter(({ pic }) => { const r = pic.getBoundingClientRect(); return Math.min(r.bottom, room.bottom) - Math.max(r.top, room.top) > r.height * 0.4; })
    .sort((a, b) => rank(a) - rank(b) || a.card.getBoundingClientRect().top - b.card.getBoundingClientRect().top)
    .slice(0, 12);
}

interface Box { x: number; y: number; w: number; h: number }
const boxOf = (el: HTMLElement): Box => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

/** Everything that is laid over the screen: the folder in two halves, with room for pictures between them. */
function stageFor(folder: HTMLElement) {
  const layer = document.createElement('div');
  layer.className = 'unfold';
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  const b = boxOf(folder);
  const half = (name: string) => {
    const el = eager(folder.cloneNode(true) as HTMLElement);
    el.classList.add(name);
    el.style.cssText += `;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`;
    layer.append(el);
    return el;
  };
  const rear = half('rear'), fore = half('fore');
  document.querySelector('.app')!.append(layer);
  folder.style.visibility = 'hidden';
  const all: Animation[] = [];
  const run = (el: Element, frames: Keyframe[], o: KeyframeAnimationOptions) => { const a = el.animate(frames, { fill: 'both', ...o }); all.push(a); return a; };
  return { layer, rear, fore, b, all, run };
}
type Stage = ReturnType<typeof stageFor>;

/** Where a picture lies in the folder, when the folder is at `at`. */
function nest(folder: HTMLElement, at: Box, id: string, w: number, h: number, i: number): Pose {
  const k = at.w / folder.offsetWidth;
  const peek = [...folder.querySelectorAll<HTMLElement>('.peek')].find((p) => p.dataset.peek === id);
  if (peek) {
    const s = Math.min((peek.offsetWidth * k) / w, (at.h * 0.85) / h);
    return { x: at.x + (peek.offsetLeft + peek.offsetWidth / 2) * k, y: at.y + peek.offsetTop * k + (h * s) / 2, s, r: [-7, 2, 8][[...folder.querySelectorAll('.peek')].indexOf(peek)] ?? 0 };
  }
  const s = Math.min((at.w * 0.42) / w, (at.h * 0.46) / h);
  return { x: at.x + at.w * [0.34, 0.62, 0.48][i % 3], y: at.y + at.h * 0.5 + (h * s) / 2, s, r: [-4, 4, 0][i % 3] };
}

/** Sends one picture on its way, out of the folder or back into it. */
function send(st: Stage, folder: HTMLElement, at: Box, t: Thing, i: number, o: { delay: number; duration: number; back?: boolean }) {
  const w = t.pic.offsetWidth, h = t.pic.offsetHeight, q = corners(t.pic);
  const mid = { x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4 };
  const left = mid.x - w / 2, top = mid.y - h / 2;
  const own = getComputedStyle(t.pic);
  const box = document.createElement('div');
  box.className = 'flyer';
  box.style.cssText = `left:${left}px;top:${top}px;width:${w}px;height:${h}px`;
  for (const v of ['--tone', '--gx', '--edge']) box.style.setProperty(v, own.getPropertyValue(v));
  const flat = document.createElement('div');
  const copy = eager(t.pic.cloneNode(true) as HTMLElement);
  copy.style.cssText = `position:absolute;inset:0;margin:0;width:100%;height:100%;aspect-ratio:auto;transform:none;visibility:visible;opacity:1;border-radius:${own.borderRadius}`;
  const peek = [...st.rear.querySelectorAll<HTMLElement>('.peek')].find((p) => p.dataset.peek === t.id);
  // The peeking picture is loaded already. The page's own may be a larger one that is still on its way.
  const seen = peek?.querySelector('img'), mine = copy.querySelector('img');
  if (!o.back && seen && mine) mine.src = seen.src;
  const from = nest(folder, at, t.id, w, h, i);
  const rim = document.createElement('i');
  rim.style.cssText = `border-width:${(2 * at.w) / folder.offsetWidth / from.s}px;border-radius:${own.borderRadius}`;
  flat.append(copy, rim);
  box.append(flat);
  st.layer.append(box);

  const front = at.y + at.h * 0.44;
  const { poses, pass } = arc(from, mid, { w, h }, front, Math.min(at.h * (o.back ? 1.5 : 1.9), innerHeight * 0.5), o.back);
  const time = { delay: o.delay, duration: o.duration };
  const frames = poses.map((p) => ({ transform: `translate3d(${(p.x - mid.x).toFixed(2)}px, ${(p.y - mid.y).toFixed(2)}px, 0) perspective(900px) rotate(${p.r.toFixed(2)}deg) rotateY(${p.tilt.toFixed(2)}deg) scale(${p.s.toFixed(4)})` }));
  const fly = st.run(box, frames, time);
  const lying = { transform: 'matrix3d(1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1)' };
  const leaning = { transform: `matrix3d(${quad(w, h, q.map((p) => ({ x: p.x - left, y: p.y - top }))).map((n) => +n.toFixed(8)).join()})` };
  const level = [o.back ? 0 : 0.35, o.back ? 0.5 : 0.95];
  st.run(flat, (o.back ? [{ ...leaning, offset: 0 }, { ...lying, offset: level[1] }, { ...lying, offset: 1 }] : [{ ...lying, offset: 0 }, { ...lying, offset: level[0] }, { ...leaning, offset: level[1] }, { ...leaning, offset: 1 }]), time);
  st.run(rim, o.back ? [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0, offset: 0.45 }, { opacity: 0 }], time);
  const end = o.delay + o.duration;
  if (o.back) {
    if (peek) st.run(peek, [{ opacity: 0 }, { opacity: 1 }], { delay: end - 90, duration: 90 });
    st.run(box, [{ opacity: 1 }, { opacity: 0 }], { delay: end - (peek ? 20 : 60), duration: peek ? 80 : 60 });
  } else {
    if (peek) st.run(peek, [{ opacity: 1 }, { opacity: 0 }], { delay: o.delay, duration: 110 });
    // Almost unseen, but not quite: the phone then has it painted before it has to move.
    st.run(box, [{ opacity: 0.01 }, { opacity: 1 }], { delay: o.delay, duration: peek ? 90 : 1 });
  }
  // Behind the front while it is in the folder, before it once it is clear. A single change, not an animation, which would keep the page busy.
  box.style.zIndex = o.back ? '4' : '2';
  void fly.ready.then(() => setTimeout(() => { box.style.zIndex = o.back ? '2' : '4'; }, o.delay + pass * o.duration), () => {});
  return end;
}

const move = (b: Box, to: Box) => `translate3d(${to.x - b.x}px, ${to.y - b.y}px, 0) scale(${to.w / b.w})`;
const flap = (deg: number) => `perspective(700px) rotateX(${deg}deg)`;

/**
 * Ends at once when the screen is touched, so nobody has to wait for it. The copies stay a few frames longer than
 * needed: the real pictures under them are then painted, and nothing blinks.
 */
function manage(st: Stage, tidy: () => void) {
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    removeEventListener('pointerdown', end, true);
    if (running === end) running = undefined;
    st.all.forEach((a) => a.finish());
    tidy();
    void frame().then(frame).then(() => wait(90)).then(() => st.layer.remove());
  };
  addEventListener('pointerdown', end, true);
  running = end;
  return { end, over: () => over };
}
const settled = (st: Stage) => Promise.all(st.all.map((a) => a.finished.catch(() => {})));

function unfold(folder: HTMLElement, root: HTMLElement) {
  const st = stageFor(folder), { b, run } = st;
  // The cards are simply there, under a sheet that looks like the empty page. Fading that one flat sheet is far less work for a phone than fading the cards.
  const sheet = document.createElement('div');
  sheet.className = 'pagesheet';
  root.append(sheet);
  const fab = root.querySelector<HTMLElement>('.fab'), badge = root.querySelector<HTMLElement>('.badge')!;
  const bits = [fab, badge].filter((x) => !!x), own: Animation[] = [];
  bits.forEach((x) => { x.style.opacity = '0'; });
  let list: Thing[] = [];
  const { end, over } = manage(st, () => {
    folder.style.visibility = '';
    bits.forEach((x) => { x.style.opacity = ''; });
    list.forEach((t) => { t.pic.style.visibility = ''; });
    own.forEach((a) => a.cancel());
    sheet.remove();
  });
  /** For parts of the page itself, which must be left as they were. */
  const mine = (el: Element, frames: Keyframe[], o: KeyframeAnimationOptions) => own.push(run(el, frames, o));

  const w = Math.max(b.w * 1.12, Math.min(300, innerWidth * 0.5)), h = (w * b.h) / b.w;
  const at = { x: (innerWidth - w) / 2, y: Math.min(innerHeight * 0.6, innerHeight - h * 1.25), w, h };
  // Many pictures leave closer together, so a full folder takes no longer.
  const n = things(root, folder).length, step = Math.min(52, 240 / Math.max(1, n - 1)), last = LIFT + step * Math.max(0, n - 1);
  // The empty folder sinks away where it stands.
  const leave = last + 190, total = leave + 280, low = { x: at.x + at.w * 0.06, y: at.y + at.h * 0.3, w: at.w * 0.88, h: at.h * 0.88 };
  for (const half of [st.rear, st.fore]) {
    run(half, [
      { transform: move(b, b), easing: 'cubic-bezier(.35, 0, .2, 1)' },
      { transform: move(b, at), offset: LIFT / total },
      { transform: move(b, at), offset: leave / total, easing: 'cubic-bezier(.4, 0, .8, .6)' },
      { transform: move(b, low) },
    ], { duration: total });
    run(half, [{ opacity: 1 }, { opacity: 0 }], { delay: leave, duration: 260, easing: 'ease-in' });
  }
  run(st.fore.querySelector('.front')!, [{ transform: flap(0), easing: ease }, { transform: flap(-32) }], { delay: LIFT * 0.4, duration: 260 });
  mine(badge, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)' }], { delay: leave, duration: 300, easing: 'cubic-bezier(.3, 1.4, .5, 1)' });

  const begun = performance.now();
  void (async () => {
    // The cards lean by where they are on the screen, which is known only after the page was drawn once.
    await frame();
    await frame();
    if (over()) return;
    const went = performance.now() - begun;
    list = things(root, folder);
    const sent = list.map((t, i) => send(st, folder, at, t, i, { delay: Math.max(0, LIFT + i * step - went), duration: FLY }));
    list.forEach((t) => { t.pic.style.visibility = 'hidden'; });
    const landed = Math.max(LIFT, ...sent);
    run(sheet, [{ opacity: 1 }, { opacity: 0 }], { delay: LIFT + 150, duration: 440, easing: 'ease-in-out' });
    if (fab) mine(fab, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)' }], { delay: landed - 120, duration: 240, easing: 'cubic-bezier(.3, 1.4, .5, 1)' });
    await settled(st);
    // A large picture that is not there yet keeps its small copy in front a little longer.
    await Promise.race([Promise.all(list.map((t) => t.pic.querySelector('img')?.decode().catch(() => {}))), wait(700)]);
    end();
  })();
}

function foldUp(folder: HTMLElement, root: HTMLElement) {
  const list = things(root, folder);
  const st = stageFor(folder), { b, run } = st;
  const { end } = manage(st, () => { folder.style.visibility = ''; });
  const last = HOMESTEP * Math.max(0, list.length - 1), total = last + HOME;
  // Those that peek out go in last, in front of the others.
  list.reverse().forEach((t, i) => send(st, folder, b, t, i, { delay: i * HOMESTEP, duration: HOME, back: true }));
  list.forEach((t) => { t.pic.style.visibility = 'hidden'; });
  for (const half of [st.rear, st.fore]) {
    run(half, [{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
    run(half, [{ transform: 'none' }, { transform: 'translateY(5px) scale(1.03, .97)', offset: 0.4 }, { transform: 'none' }], { delay: total - 60, duration: 240, easing: 'ease-out' });
  }
  run(st.fore.querySelector('.front')!, [{ transform: flap(0) }, { transform: flap(-32), offset: 0.3 }, { transform: flap(-32), offset: 0.75, easing: 'ease-in' }, { transform: flap(0) }], { duration: total + 60 });
  void settled(st).then(end);
}
