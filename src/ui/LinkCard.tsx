import { Link2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { t } from '../lib/lang';
import { src } from '../lib/native';
import { useLooking } from '../lib/preview';
import { hostOf } from '../lib/sort';
import { labelColor } from '../lib/tint';
import type { Media } from '../lib/types';

/** How far the card leans towards the finger, in degrees. */
const LEAN = 11;
const lean = (el: HTMLElement, x = 0, y = 0) => {
  el.style.setProperty('--rx', `${(-y * LEAN).toFixed(1)}deg`);
  el.style.setProperty('--ry', `${(x * LEAN).toFixed(1)}deg`);
  el.style.setProperty('--gx', `${(50 + x * 60).toFixed(0)}%`);
};

/**
 * The blurred light behind a card, painted once into a very small picture that is then stretched. A blur by the
 * phone's screen is worked out again for every frame that moves, for every card, which makes it stutter.
 */
const baked = new Map<string, string>();
function bake(img: HTMLImageElement) {
  const c = document.createElement('canvas'), w = 48, h = Math.max(20, Math.min(110, Math.round((w * img.naturalHeight) / img.naturalWidth) || w));
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  x.filter = 'blur(4.5px) saturate(1.5)';
  x.drawImage(img, -10, -10, w + 20, h + 20);
  return c.toDataURL('image/jpeg', 0.85);
}
/** A link as a thick card with the picture of its page standing in front. The card leans under a finger, and as it scrolls by. */
export function LinkCard({ item, url, title, note, media, side, big, slim, onClick, children }: { /** The saved thing it stands for. */ item?: string; url: string; title?: string; note?: string; media?: Media; side?: 'l' | 'r'; big?: boolean; /** Its picture is already on the page, so it takes one low row. */ slim?: boolean; onClick: () => void; children?: ReactNode }) {
  const host = hostOf(url);
  const looking = useLooking((s) => s.urls.includes(url)) && !media;
  const small = media && (src.thumb(media) || src.full(media));
  const [, painted] = useState(0);
  const glow = small ? baked.get(small) : undefined;
  const light = (img: HTMLImageElement) => {
    if (!small || baked.has(small)) return;
    if (baked.size > 300) baked.clear();
    baked.set(small, bake(img));
    painted((n) => n + 1);
  };
  const follow = (e: React.PointerEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const at = (v: number) => Math.max(-1, Math.min(1, v * 2 - 1));
    e.currentTarget.classList.add('held');
    lean(e.currentTarget, at((e.clientX - b.left) / b.width), at((e.clientY - b.top) / b.height));
  };
  const rest = (e: React.PointerEvent<HTMLElement>) => {
    e.currentTarget.classList.remove('held');
    lean(e.currentTarget);
  };
  return (
    <div data-item={item} className={`linkcard ${small ? 'lit' : ''} ${side ?? ''} ${slim ? 'slim' : big ? 'big' : ''}`} style={{ '--tone': labelColor(host) } as React.CSSProperties} onPointerDown={follow} onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) follow(e); }} onPointerUp={rest} onPointerCancel={rest} onPointerLeave={rest}>
      <div className="slab">
        <span className="glow">{glow && <img src={glow} alt="" decoding="sync" />}</span>
        <button className="face" onClick={onClick} aria-label={title || host}>
          <span className={`plate ${looking ? 'looking' : ''}`}>
            {small ? <img src={big && !slim ? src.full(media) : small} alt="" loading="lazy" decoding="async" onLoad={(e) => light(e.currentTarget)} /> : <span className="letter">{host.charAt(0).toUpperCase()}</span>}
            <span className="gloss" />
          </span>
          <span className="about">
            {title && <b>{title}</b>}
            {note && <span className="lines">{note}</span>}
            <small className="cut">{looking ? t('Mencari gambar', 'Getting the picture') : <><Link2 size={13} />{host}</>}</small>
          </span>
        </button>
        {children}
      </div>
    </div>
  );
}
