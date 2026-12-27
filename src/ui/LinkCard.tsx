import { Link2 } from 'lucide-react';
import type { ReactNode } from 'react';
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

/** A link as a thick card with the picture of its page standing in front. The card leans under a finger, and as it scrolls by. */
export function LinkCard({ url, title, note, media, side, big, slim, onClick, children }: { url: string; title?: string; note?: string; media?: Media; side?: 'l' | 'r'; big?: boolean; /** Its picture is already on the page, so it takes one low row. */ slim?: boolean; onClick: () => void; children?: ReactNode }) {
  const host = hostOf(url);
  const looking = useLooking((s) => s.urls.includes(url)) && !media;
  const small = media && (src.thumb(media) || src.full(media));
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
    <div className={`linkcard ${side ?? ''} ${slim ? 'slim' : big ? 'big' : ''}`} style={{ '--tone': labelColor(host) } as React.CSSProperties} onPointerDown={follow} onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) follow(e); }} onPointerUp={rest} onPointerCancel={rest} onPointerLeave={rest}>
      <div className="slab">
        <span className="glow">{small && <img src={small} alt="" loading="lazy" decoding="async" />}</span>
        <button className="face" onClick={onClick} aria-label={title || host}>
          <span className={`plate ${looking ? 'looking' : ''}`}>
            {small ? <img src={big && !slim ? src.full(media) : small} alt="" loading="lazy" decoding="async" /> : <span className="letter">{host.charAt(0).toUpperCase()}</span>}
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
