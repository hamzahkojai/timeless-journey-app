import { Building2, Bus, Coffee, FerrisWheel, GraduationCap, HeartPulse, Hotel, Landmark, LocateFixed, MapPin, Search, ShoppingBag, Store, Trees, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { t } from '../lib/lang';
import { native } from '../lib/native';
import { around, asPlace, find, openAtlas, plain, readFound, type Atlas, type Kind } from '../lib/places';
import type { Entry, Place } from '../lib/types';
import { Loop, Sheet } from '../ui/kit';

const ICONS: Record<Kind, typeof MapPin> = { mall: ShoppingBag, food: Coffee, nature: Trees, fun: FerrisWheel, stay: Hotel, pray: Landmark, health: HeartPulse, school: GraduationCap, travel: Bus, office: Building2, shop: Store };
const distance = (m?: number) => (m == null ? '' : m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`);

type Row = { key: string; name: string; under: string; Icon: typeof MapPin; place: Place };

function Body({ close, e, set, locate, locating }: { close: () => void; e: Entry; set: (p: Partial<Entry>) => void; locate: () => void; locating: boolean }) {
  const [atlas, setAtlas] = useState<Atlas>();
  // Undefined until something is typed: before that the box shows the name and the list shows what is nearby.
  const [q, setQ] = useState<string>();
  const [term, setTerm] = useState('');
  const [online, setOnline] = useState<{ term: string; places: Place[] }>();
  const lat = e.place?.lat, lon = e.place?.lon;

  useEffect(() => { openAtlas().then(setAtlas).catch(() => {}); }, []);
  useEffect(() => {
    const w = (q ?? '').trim();
    if (!w) return setTerm('');
    const s = setTimeout(() => setTerm(w), 160);
    return () => clearTimeout(s);
  }, [q]);
  useEffect(() => {
    if (term.length < 3) return setOnline(undefined);
    let old = false;
    // Offline, the names kept in the app are still there.
    const s = setTimeout(() => native.searchPlaces({ term, lat, lon }).then((r) => r.places, () => []).then((places) => !old && setOnline({ term, places: readFound(places, term) })), 500);
    return () => { old = true; clearTimeout(s); };
  }, [term]);

  const spots = !atlas ? [] : term ? find(atlas, term, { lat, lon }) : lat != null && lon != null ? around(atlas, lat, lon) : [];
  const rows: Row[] = spots.map((s) => ({ key: `${s.name}${s.lat}${s.lon}`, name: s.name, under: [s.town, distance(s.far)].filter(Boolean).join(' · '), Icon: ICONS[s.kind], place: asPlace(s) }));
  const known = new Set(spots.map((s) => plain(s.name)));
  const more: Row[] = term ? (online?.places ?? []).filter((p) => !known.has(plain(p.name!))).map((p) => ({ key: `${p.name}${p.lat}${p.lon}`, name: p.name!, under: p.address ?? '', Icon: MapPin, place: p })) : [];
  const waiting = locating && !term ? true : !atlas || (!!term && term.length >= 3 && online?.term !== term);

  const type = (name: string) => {
    setQ(name);
    set({ place: name || lat != null ? { ...e.place, name, address: undefined } : undefined });
  };
  const row = (r: Row) => (
    <button key={r.key} className="whererow" onClick={() => { set({ place: r.place }); close(); }}>
      <span className="mark"><r.Icon size={19} /></span>
      <span className="grow"><b className="cut">{r.name}</b>{r.under && <span className="cut small soft">{r.under}</span>}</span>
    </button>
  );
  return (
    <div className="wherebox">
      <label className="field row">
        <Search size={19} />
        <input value={e.place?.name ?? ''} placeholder={t('Cari atau tulis nama tempat', 'Search or type a place name')} aria-label={t('Nama tempat', 'Place name')} enterKeyHint="done" onChange={(x) => type(x.target.value)} onKeyDown={(x) => { if (x.key === 'Enter' && !x.nativeEvent.isComposing) close(); }} />
        {e.place?.name && <button aria-label={t('Kosongkan', 'Clear')} style={{ padding: 6, margin: -6 }} onClick={() => type('')}><X size={18} /></button>}
      </label>
      <div className="found">
        {!term && rows.length > 0 && <p className="small soft">{t('Dekat sini', 'Nearby')}</p>}
        {rows.map(row)}
        {more.length > 0 && <p className="small soft">{t('Dari internet', 'From the internet')}</p>}
        {more.map(row)}
        {waiting && <div className="row small soft" style={{ justifyContent: 'center', padding: 14 }}><Loop />{locating && !term && <span>{t('Mencari lokasi…', 'Finding location…')}</span>}</div>}
        {!waiting && !rows.length && !more.length && <p className="soft" style={{ padding: '10px 2px' }}>{term ? t('Tak jumpa tempat tu. Nama yang kau tulis tetap disimpan.', 'Couldn\'t find that place. The name you typed is still kept.') : lat != null ? t('Tak ada tempat yang dikenali dekat sini. Cuba cari nama dia.', 'No known places nearby. Try searching by name.') : t('Taip nama tempat, contohnya nama mall atau restoran.', 'Type the name of a place, like a mall or a restaurant.')}</p>}
      </div>
      <button className="btn wide" disabled={locating} onClick={() => { setQ(undefined); locate(); }}><LocateFixed size={18} /> {t('Guna lokasi sekarang', 'Use my current location')}</button>
      {e.place && <button className="btn wide" style={{ background: 'none', color: 'var(--danger)' }} onClick={() => { set({ place: undefined }); close(); }}>{t('Buang lokasi', 'Remove location')}</button>}
    </div>
  );
}

/** Where an entry was: picked from what is nearby, looked up by name, or simply typed. */
export function PlaceSheet({ open, close, ...rest }: { open: boolean; close: () => void; e: Entry; set: (p: Partial<Entry>) => void; locate: () => void; locating: boolean }) {
  return <Sheet open={open} close={close} title={t('Lokasi', 'Location')}><Body close={close} {...rest} /></Sheet>;
}
