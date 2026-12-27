import { ChevronRight, Mail, MoreVertical, Plus, RefreshCw, Settings } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { DAYS, dayKey, greeting, longDate, skyCss, streak } from '../lib/dates';
import { ageOn, nextBirthday, shortAge } from '../lib/age';
import { useAuto } from '../lib/auto';
import { firstName, firsts } from '../lib/firsts';
import { amount, t } from '../lib/lang';
import { discs } from '../lib/songs';
import { sorted, stateOf, toWhom } from '../lib/letters';
import { PACKS, question } from '../lib/prompts';
import { begin } from '../lib/start';
import { deleteBook, fail, live, newBook, nextQuestion, open, saveBook, useApp, visuals } from '../lib/store';
import type { Book, Kid } from '../lib/types';
import { useWide } from '../lib/wide';
import { ask, askText, Sheet, useShade } from '../ui/kit';
import { Cover, Pic } from '../ui/pieces';
import { Envelope, go as goLetter } from './Letters';
import { FolderCard, inFolder } from './Vault';
import { Standing } from './SongShelf';
import { Throwbacks } from './Throwback';

const DOTS = ['#f2c979', '#ef9d83', '#8fb8ea', '#9fd0a5', '#c3a7e8', '#e8c08e'];
const soon = (n: { days: number; age: number }) => (n.days ? `${n.days === 1 ? t('Esok', 'Tomorrow') : t(`${n.days} hari lagi`, `In ${n.days} days`)} 🎂` : t(`Genap ${n.age} 🎂`, `${n.age} today 🎂`));

/** Everyone's age today, small enough to read at a glance. A tap tells the rest. */
function Family() {
  const kids = (useApp((s) => s.settings.kids) ?? []).filter((k) => k.name && shortAge(k.birth));
  const [on, setOn] = useState(false);
  if (!kids.length) return null;
  const face = (k: Kid, i: number) => <i style={{ background: DOTS[i % DOTS.length] }}>{[...k.name][0].toUpperCase()}</i>;
  return (
    <>
      <button className="card family" aria-label={t('Umur keluarga', 'Family ages')} onClick={() => setOn(true)}>
        {kids.map((k, i) => {
          const next = nextBirthday(k.birth)!;
          return <span key={k.id}>{face(k, i)}<span style={{ minWidth: 0 }}><b>{k.name}</b>{next.days <= 14 ? <small className="soon">{soon(next)}</small> : <small>{shortAge(k.birth)}</small>}</span></span>;
        })}
      </button>
      <Sheet open={on} close={() => setOn(false)} title={t('Keluarga', 'Family')}>
        {kids.map((k) => {
          const next = nextBirthday(k.birth)!;
          const [y, m, d] = k.birth.split('-').map(Number);
          return (
            <div key={k.id} className="option">
              <span className="grow"><strong>{k.name}</strong><br /><span className="small soft">{t('Lahir', 'Born')} {longDate(new Date(y, m - 1, d).getTime())}</span></span>
              <span style={{ textAlign: 'right' }}><strong>{ageOn(k.birth, Date.now())}</strong><br /><span className="small soft">{next.days ? t(`${next.days} hari lagi genap ${next.age}`, `Turns ${next.age} in ${amount(next.days, '', 'day')}`) : t('Selamat hari jadi!', 'Happy birthday!')}</span></span>
            </div>
          );
        })}
        <button className="option" onClick={() => { setOn(false); open({ name: 'settings' }); }}><Settings size={19} /> {t('Ubah dalam Tetapan', 'Change in Settings')}</button>
      </Sheet>
    </>
  );
}

export function Shelf({ openBook }: { openBook: (b: Book, el: HTMLElement) => void }) {
  const entries = useApp((s) => s.entries);
  const books = useApp((s) => s.books);
  const settings = useApp((s) => s.settings);
  const [menu, setMenu] = useState<Book>();
  const now = Date.now();
  const all = useMemo(() => live(entries), [entries]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of all) c[e.bookId] = (c[e.bookId] ?? 0) + 1;
    return c;
  }, [all]);
  const list = Object.values(books).sort((a, b) => a.createdAt - b.createdAt);
  const marks = useMemo(() => firsts(all), [all]);
  const records = useMemo(() => discs(all), [all]);
  const run = useMemo(() => streak(all.map((e) => e.at)), [all]);
  const today = dayKey(now);
  const past = all.filter((e) => dayKey(e.at).slice(5) === today.slice(5) && dayKey(e.at) !== today);
  const saved = Math.max(settings.lastBackup ?? 0, useAuto((s) => s.auto?.ok) ?? 0);
  const stale = all.length >= 10 && now - saved > 30 * 864e5;
  const ask1 = question(settings.asked?.turn ?? 0, settings.myPrompts, settings.packsOff);
  useEffect(() => nextQuestion(), [today]);
  const { shade, onScroll } = useShade(60);
  /** How many books stand on one board. */
  const across = useWide() ? 4 : 2;

  const folders = useApp((s) => s.folders);
  const items = useApp((s) => s.items);
  const sets = useMemo(() => Object.values(folders).map((f) => ({ f, items: inFolder(items, f.id) })).filter((x) => x.items.length).sort((a, b) => b.items[0].createdAt - a.items[0].createdAt).slice(0, 8), [folders, items]);

  const letters = useApp((s) => s.letters);
  const post = useMemo(() => sorted(letters), [letters, today]);
  const arrived = post.find((l) => stateOf(l) === 'here');

  const add = async () => {
    const name = await askText(t('Nama buku baru', 'Name of the new book'));
    if (name) await newBook(name).then((b) => open({ name: 'cover', bookId: b.id })).catch(fail);
  };

  return (
    <div className="tab">
      {shade}
      <div className="scroll tabbed home" onScroll={onScroll}>
        <div className="hello" style={{ background: skyCss(now) }}>
          <motion.div className="orb" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 1.4, ease: [0.2, 0.8, 0.2, 1] }} />
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <div className="grow">
              <h1>{greeting()}{settings.name ? `, ${settings.name}` : ''}</h1>
              <p style={{ paddingTop: 5 }}>{DAYS[new Date(now).getDay()]}, {longDate(now)}</p>
              <p style={{ paddingTop: 16, paddingBottom: 12, fontWeight: 600 }}>{run > 1 ? t(`${run} hari berturut-turut menulis`, `${run} days in a row`) : all.length ? t(`${all.length} entri setakat ini`, `${amount(all.length, '', 'entry', 'entries')} so far`) : t('Buku pertama dah sedia', 'Your first book is ready')}</p>
            </div>
            <button className="icon" style={{ background: '#0c182650' }} aria-label={t('Tetapan', 'Settings')} onClick={() => open({ name: 'settings' })}><Settings size={21} /></button>
          </div>
        </div>

        <div className="aside">
        <Throwbacks />
        <div className="question today">
          <button className="icon" style={{ position: 'absolute', right: 8, top: 8 }} aria-label={t('Soalan lain', 'Another question')} onClick={() => nextQuestion(true)}><RefreshCw size={18} /></button>
          <span className="small" style={{ color: '#8f4430', fontWeight: 600 }}>{t('Soalan hari ini', 'Today\'s question')}</span>
          <motion.h2 key={ask1} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }}>{ask1}</motion.h2>
          <div className="row" style={{ gap: 8 }}><button className="btn small ink" onClick={() => begin('write', undefined, ask1)}>{t('Jawab', 'Answer')}</button><button className="btn small pale" onClick={() => open({ name: 'prompts' })}>{t('Semua soalan', 'All questions')}</button></div>
        </div>

        <Family />

        {arrived && (
          <button className="card row arrived" onClick={() => goLetter(arrived)}><Mail size={24} /><span className="grow"><strong>{t('Surat dah sampai', 'A letter has arrived')}</strong><br /><span className="small">{t(`Untuk ${toWhom(arrived)}, ditulis ${longDate(arrived.sealedAt!)}`, `For ${toWhom(arrived)}, written ${longDate(arrived.sealedAt!)}`)}</span></span><ChevronRight size={20} /></button>
        )}

        </div>
        <div className="shelf">
          {list.map((b, i) => (
            <div className="slot" key={b.id}>
              <div className="stand">
                <motion.button
                  className="book lean" aria-label={t(`Buka ${b.name}`, `Open ${b.name}`)}
                  onClick={(ev) => openBook(b, ev.currentTarget)}
                  initial={{ y: -26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.08 * Math.min(i, 6), type: 'spring', stiffness: 260, damping: 18 }}
                  style={{ rotateY: -14 }}
                ><Cover book={b} /></motion.button>
              </div>
              <div className="ledge" />
              <div className="label">
                <div style={{ fontWeight: 600 }}>{b.name}</div>
                <button className="soft small" style={{ minHeight: 34, display: 'inline-flex', alignItems: 'center', gap: 3 }} onClick={() => setMenu(b)} aria-label={t(`Pilihan ${b.name}`, `Options for ${b.name}`)}>
                  {amount(counts[b.id] ?? 0, 'entri', 'entry', 'entries')} <MoreVertical size={15} />
                </button>
              </div>
            </div>
          ))}
          <div className="slot">
            <div className="stand"><button className="blankbook" onClick={add} aria-label={t('Buku baru', 'New book')}><Plus size={30} /></button></div>
            <div className="ledge" />
            <div className="label"><div className="soft">{t('Buku baru', 'New book')}</div></div>
          </div>
          {Array.from({ length: (across - ((list.length + 1) % across)) % across }, (_, i) => <div key={i} className="slot" aria-hidden="true"><div className="stand" /><div className="ledge" /></div>)}
        </div>

        <div className="rest">
          <section>
            <button className="row" style={{ width: '100%', paddingBottom: 12 }} onClick={() => open({ name: 'vault' })}>
              <h2 className="grow">{t('Simpanan', 'Saved')}</h2>{sets.length > 0 && <span className="small soft">{t('Semua folder', 'All folders')}</span>}<ChevronRight size={20} />
            </button>
            {sets.length ? (
              <div className="hscroll strip">{sets.map(({ f, items }) => <FolderCard key={f.id} f={f} items={items} onClick={() => open({ name: 'folder', id: f.id })} />)}</div>
            ) : (
              <button className="card row" style={{ width: '100%', padding: 16 }} onClick={() => open({ name: 'vault', add: true })}><span className="grow"><strong>{t('Simpan link, gambar dan nota', 'Save links, photos and notes')}</strong><br /><span className="small soft">{t('App susun dalam folder ikut kategori.', 'The app sorts them into folders by topic.')}</span></span><Plus size={22} /></button>
            )}
          </section>
          {records.length > 0 && (
            <section>
              <button className="row" style={{ width: '100%', paddingBottom: 12 }} onClick={() => open({ name: 'songs' })}>
                <h2 className="grow">{t('Rak lagu', 'Record shelf')}</h2><span className="small soft">{amount(records.length, 'lagu', 'song')}</span><ChevronRight size={20} />
              </button>
              <button className="records mini" aria-label={t('Buka rak lagu', 'Open the record shelf')} onClick={() => open({ name: 'songs' })}>
                <span className="row3d">{records.slice(0, 14).map((d) => <span key={d.key} className="slotted"><Standing disc={d} /></span>)}</span><i className="plank" />
              </button>
            </section>
          )}
          <section>
            <button className="row" style={{ width: '100%', paddingBottom: 12 }} onClick={() => open({ name: 'letters' })}>
              <h2 className="grow">{t('Surat untuk masa depan', 'Letters to the future')}</h2><ChevronRight size={20} />
            </button>
            {post.length ? (
              <div className="hscroll strip">{post.slice(0, 8).map((l) => <Envelope key={l.id} l={l} small onClick={() => goLetter(l)} />)}</div>
            ) : (
              <button className="card row" style={{ width: '100%', padding: 16 }} onClick={() => open({ name: 'write' })}><span className="grow"><strong>{t('Tulis sekarang, buka nanti', 'Write now, open later')}</strong><br /><span className="small soft">{t('Surat terkunci sampai tarikh yang kau pilih.', 'The letter stays locked until the date you choose.')}</span></span><Plus size={22} /></button>
            )}
          </section>
          <section>
            <button className="row" style={{ width: '100%', paddingBottom: 12 }} onClick={() => open({ name: 'firsts' })}>
              <h2 className="grow">{t('Kali pertama', 'First times')}</h2>{marks.length > 0 && <span className="small soft">{marks.length} {t('ditanda', 'marked')}</span>}<ChevronRight size={20} />
            </button>
            {marks.length ? (
              <div className="hscroll strip">
                {marks.slice(0, 10).map((e) => (
                  <button key={e.id} className="card mark" onClick={() => open({ name: 'entry', id: e.id, list: marks.map((x) => x.id) })}>
                    <div style={{ height: 104, background: skyCss(e.at) }}>{visuals(e)[0] && <Pic m={visuals(e)[0]} />}<span className="medal">{e.first!.face}</span></div>
                    <div style={{ padding: '18px 12px 12px' }}><strong>{firstName(e.first!)}</strong><p className="small soft">{longDate(e.at)}</p></div>
                  </button>
                ))}
              </div>
            ) : (
              <button className="card row" style={{ width: '100%', padding: 16 }} onClick={() => open({ name: 'firsts' })}><span className="grow"><strong>{t('Gigi, langkah, perkataan pertama', 'First tooth, first steps, first word')}</strong><br /><span className="small soft">{t('Tanda dengan gambar dan tarikh.', 'Mark them with a photo and a date.')}</span></span><Plus size={22} /></button>
            )}
          </section>
          {past.length > 0 && (
            <section>
              <h2 style={{ paddingBottom: 12 }}>{t('Entri pada hari ini dulu', 'Entries from this day')}</h2>
              <div className="hscroll" style={{ margin: '0 -18px', padding: '0 18px' }}>
                {past.map((e) => (
                  <button key={e.id} className="card" style={{ width: 210, flex: 'none', overflow: 'hidden' }} onClick={() => open({ name: 'entry', id: e.id, list: past.map((x) => x.id) })}>
                    <div style={{ height: 130, background: skyCss(e.at) }}>{visuals(e)[0] && <Pic m={visuals(e)[0]} />}</div>
                    <div style={{ padding: 12 }}>
                      <strong>{amount(new Date(now).getFullYear() - new Date(e.at).getFullYear(), 'tahun lepas', 'year ago', 'years ago')}</strong>
                      <p className="small soft cut">{e.title || e.text || longDate(e.at)}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section>
            <button className="row" style={{ width: '100%', paddingBottom: 12 }} onClick={() => open({ name: 'prompts' })}>
              <h2 className="grow">{t('Kalau tak tahu nak tulis apa', 'When you don\'t know what to write')}</h2><ChevronRight size={20} />
            </button>
            <div className="hscroll" style={{ margin: '0 -18px', padding: '0 18px' }}>
              {PACKS.map((p) => (
                <button key={p.id} onClick={() => open({ name: 'prompts', pack: p.id })} style={{ flex: 'none', width: 136, height: 104, borderRadius: 18, padding: 14, background: p.color, color: '#1a2434', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <strong style={{ fontFamily: 'var(--display)' }}>{p.face} {p.name}</strong>
                  <span style={{ fontSize: '0.78rem', lineHeight: 1.25 }}>{p.about}</span>
                </button>
              ))}
            </div>
          </section>

          {stale && (
            <button className="card row" style={{ padding: 16 }} onClick={() => open({ name: 'settings' })}>
              <span className="grow"><strong>{t('Masa untuk backup', 'Time for a backup')}</strong><br /><span className="small soft">{saved ? t(`Kali terakhir pada ${longDate(saved)}.`, `The last one was on ${longDate(saved)}.`) : t('Jurnal ni belum pernah di-backup.', 'This journal has never been backed up.')}</span></span>
              <ChevronRight size={20} />
            </button>
          )}
        </div>
      </div>

      <Sheet open={!!menu} close={() => setMenu(undefined)} title={menu?.name}>
        {menu && (
          <>
            <button className="option" onClick={() => { setMenu(undefined); open({ name: 'cover', bookId: menu.id }); }}>{t('Tukar style dan hias kulit', 'Change the cover style')}</button>
            {!!counts[menu.id] && <button className="option" onClick={() => { setMenu(undefined); open({ name: 'print', bookId: menu.id }); }}>{t('Buat buku PDF', 'Make a PDF book')}</button>}
            <button className="option" onClick={async () => { setMenu(undefined); const n = await askText(t('Tukar nama buku', 'Rename the book'), menu.name); if (n) saveBook({ ...menu, name: n }).catch(fail); }}>{t('Tukar nama', 'Rename')}</button>
            {list.length > 1 && (
              <button className="option" style={{ color: 'var(--danger)' }} onClick={async () => {
                setMenu(undefined);
                const n = counts[menu.id] ?? 0;
                const yes = await ask({ title: t(`Buang buku ${menu.name}?`, `Delete ${menu.name}?`), text: n ? t(`${n} entri di dalamnya masuk ke tong sampah selama 30 hari.`, `${amount(n, '', 'entry', 'entries')} will go to the trash for 30 days.`) : t('Buku ni kosong.', 'This book is empty.'), options: [{ id: 'y', label: t('Buang buku', 'Delete book') }] });
                if (yes) deleteBook(menu.id).catch(fail);
              }}>{t('Buang buku', 'Delete book')}</button>
            )}
          </>
        )}
      </Sheet>
    </div>
  );
}
