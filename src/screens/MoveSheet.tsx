import { amount, t } from '../lib/lang';
import { live, useApp } from '../lib/store';
import { Sheet } from '../ui/kit';
import { Cover, Pic } from '../ui/pieces';

/** Asks which book entries should go to. */
export function MoveSheet({ open, close, from, count, done }: { open: boolean; close: () => void; from: string; count: number; done: (bookId: string) => void }) {
  const books = useApp((s) => s.books);
  const entries = useApp((s) => s.entries);
  return (
    <Sheet open={open} close={close} title={t(`Pindahkan ${count} entri ke`, `Move ${amount(count, '', 'entry', 'entries')} to`)}>
      {Object.values(books).filter((b) => b.id !== from).map((b) => (
        <button key={b.id} className="option" onClick={() => done(b.id)}>
          <span style={{ width: 30, height: 40, borderRadius: 4, flex: 'none', overflow: 'hidden', position: 'relative', background: b.cover.color }}>{b.cover.style ? <Cover book={b} bare /> : b.cover.photo && <Pic m={b.cover.photo} />}</span>
          <span className="grow"><strong>{b.name}</strong><br /><span className="small soft">{amount(live(entries, b.id).length, 'entri', 'entry', 'entries')}</span></span>
        </button>
      ))}
    </Sheet>
  );
}
