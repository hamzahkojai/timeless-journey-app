import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../lib/lang';
import { src } from '../lib/native';
import { live, open, useApp } from '../lib/store';
import type { Entry } from '../lib/types';
import { Sheet } from '../ui/kit';
import { EntryCard } from '../ui/pieces';

export function MapView() {
  const entries = useApp((s) => s.entries);
  const box = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState<Entry[]>();
  const placed = useMemo(() => live(entries).filter((e) => e.place?.lat != null && e.place.lon != null), [entries]);

  useEffect(() => {
    if (!placed.length || !box.current) return;
    const map = L.map(box.current, { zoomControl: false, attributionControl: true });
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    map.fitBounds(L.latLngBounds(placed.map((e) => [e.place!.lat!, e.place!.lon!])), { padding: [70, 90], maxZoom: 14, animate: false });
    const pins = L.layerGroup().addTo(map);
    const draw = () => {
      pins.clearLayers();
      const near = new Map<string, Entry[]>();
      for (const e of placed) {
        const p = map.project([e.place!.lat!, e.place!.lon!]);
        const k = `${Math.round(p.x / 66)},${Math.round(p.y / 66)}`;
        near.set(k, [...(near.get(k) ?? []), e]);
      }
      for (const group of near.values()) {
        const pic = group.flatMap((e) => e.media).find((m) => m.thumb);
        const el = document.createElement('div');
        el.style.cssText = 'width:100%;height:100%';
        if (pic) el.append(Object.assign(new Image(), { src: src.thumb(pic), alt: '' }));
        if (group.length > 1) el.append(Object.assign(document.createElement('b'), { textContent: String(group.length) }));
        L.marker([group[0].place!.lat!, group[0].place!.lon!], { icon: L.divIcon({ className: 'pin', html: el }), title: group[0].place!.name })
          .on('click', () => setHere(group))
          .addTo(pins);
      }
    };
    draw();
    map.on('zoomend', draw);
    return () => void map.remove();
  }, [placed]);

  return (
    <div className="tab">
      <div className="head"><h1>{t('Peta', 'Map')}</h1></div>
      {placed.length ? <div ref={box} style={{ flex: 1, marginBottom: 'calc(var(--bottom) + 72px)', zIndex: 0 }} /> : (
        <div className="empty"><h2>{t('Peta masih kosong', 'The map is still empty')}</h2><p>{t('Gambar yang ada lokasi akan muncul di sini, di tempat ia diambil.', 'Photos with a location will show up here, where they were taken.')}</p></div>
      )}
      <Sheet open={!!here} close={() => setHere(undefined)} title={here?.[0].place?.name?.split(',')[0] ?? t('Di sini', 'Here')}>
        {here?.map((e) => <EntryCard key={e.id} e={e} onClick={() => { setHere(undefined); open({ name: 'entry', id: e.id, list: here.map((x) => x.id) }); }} />)}
      </Sheet>
    </div>
  );
}
