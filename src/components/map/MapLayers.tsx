'use client';

import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';

const KINDS = {
  project: ['Upcoming projects', '#DC2626'],
  road: ['Roads', '#EA580C'],
  industrial: ['Industrial areas', '#A21CAF'],
  water: ['Water bodies', '#0369A1'],
} as const;
type Kind = keyof typeof KINDS;

const color: any = ['match', ['get', 'layer'], ...Object.entries(KINDS).flatMap(([k, v]) => [k, v[1]]), '#475569'];
const IDS = ['x-fill', 'x-line', 'x-dash', 'x-point'];
const shape = (type: string): any => ['==', ['geometry-type'], type];
// Lines with status "proposed" are dashed; all other outlines are solid
const BASE: any = {
  'x-fill': shape('Polygon'),
  'x-line': ['all', ['!=', ['geometry-type'], 'Point'], ['!=', ['get', 'status'], 'proposed']],
  'x-dash': ['all', ['!=', ['geometry-type'], 'Point'], ['==', ['get', 'status'], 'proposed']],
  'x-point': shape('Point'),
};

export function MapLayers({ map, canUpload }: { map: maplibregl.Map; canUpload: boolean }) {
  const [data, setData] = useState<GeoJSON.FeatureCollection | null>(null);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState<Kind[]>(Object.keys(KINDS) as Kind[]);
  const [warning, setWarning] = useState('');

  const uploaded = useRef(false);
  const [near, setNear] = useState('');
  const [retry, setRetry] = useState(0);
  // Nothing is downloaded until a layer is ticked
  const active = hidden.length < Object.keys(KINDS).length;
  const [text, setText] = useState('');
  const [status, setStatus] = useState('all');
  const [views, setViews] = useState<{ name: string; center: [number, number]; zoom: number }[]>([]);

  useEffect(() => {
    try { setViews(JSON.parse(localStorage.getItem('plotu-views') ?? '[]')); } catch { /* no saved places */ }
  }, []);

  const saveViews = (next: typeof views) => {
    setViews(next);
    try { localStorage.setItem('plotu-views', JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  const found = text.length < 2 ? [] : (data?.features ?? []).filter((f) => String(f.properties?.name).toLowerCase().includes(text.toLowerCase())).slice(0, 5);

  useEffect(() => {
    const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
    let ctrl: AbortController | undefined;
    const load = async () => {
      if (uploaded.current) return;
      setWarning('');
      ctrl?.abort();
      ctrl = new AbortController();
      if (!active) { setData(empty); return; }
      if (map.getZoom() < 11) { setData(empty); setWarning('Zoom in closer to see layers.'); return; }
      setWarning('Loading…');
      try {
        const res = await fetch(`/api/map-data?bbox=${map.getBounds().toArray().flat().join(',')}`, { signal: ctrl.signal });
        const json = await res.json();
        if (res.ok) { setData(json); setWarning(''); }
        else { setData(empty); setWarning(json.error); }
      } catch { /* replaced by a newer request */ }
    };
    void load();
    map.on('moveend', load);
    return () => { ctrl?.abort(); map.off('moveend', load); };
  }, [map, active, retry]);

  useEffect(() => {
    if (!data) return;
    const source = map.getSource('extra') as maplibregl.GeoJSONSource | undefined;
    if (source) { source.setData(data); return; }
    map.addSource('extra', { type: 'geojson', data });
    map.addLayer({ id: 'x-fill', type: 'fill', source: 'extra', paint: { 'fill-color': color, 'fill-opacity': 0.2 } });
    map.addLayer({ id: 'x-line', type: 'line', source: 'extra', paint: { 'line-color': color, 'line-width': ['match', ['get', 'road_class'], 'motorway', 6, 'trunk', 4, 3] } });
    map.addLayer({ id: 'x-dash', type: 'line', source: 'extra', paint: { 'line-color': color, 'line-width': 3, 'line-dasharray': [2, 2] } });
    map.addLayer({ id: 'x-point', type: 'circle', source: 'extra', paint: { 'circle-color': color, 'circle-radius': 7, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
  }, [data, map]);

  useEffect(() => {
    if (!map.getSource('extra')) return;
    for (const id of IDS) map.setFilter(id, ['all', BASE[id], ['!', ['in', ['get', 'layer'], ['literal', hidden]]],
      status === 'all' ? true : ['any', ['!=', ['get', 'layer'], 'project'], ['==', ['get', 'status'], status]]]);
  }, [hidden, status, data, map]);

  useEffect(() => {
    const popup = (e: maplibregl.MapMouseEvent) => {
      if (!map.getLayer('x-fill')) return;
      const hit = map.queryRenderedFeatures(e.point, { layers: IDS })[0];
      if (!hit) return;
      const box = document.createElement('div');
      for (const [key, value] of Object.entries(hit.properties)) {
        const row = document.createElement('div');
        row.textContent = `${key}: ${value}`; // textContent keeps uploaded text from running as HTML
        box.appendChild(row);
      }
      new maplibregl.Popup().setLngLat(e.lngLat).setDOMContent(box).addTo(map);
    };
    // Warn when the middle of the screen is inside a water or buffer shape
    const check = () => {
      const here = turf.point(map.getCenter().toArray());
      const hit = map.getZoom() >= 11 && data?.features.find((f) =>
        ['water', 'buffer'].includes(f.properties?.layer) && f.geometry.type.includes('Polygon') &&
        turf.booleanPointInPolygon(here, f as GeoJSON.Feature<GeoJSON.Polygon>));
      setNear(hit ? `⚠ Inside ${hit.properties?.name}. Check the rules before buying.` : '');
    };
    map.on('click', popup);
    map.on('moveend', check);
    check();
    return () => { map.off('click', popup); map.off('moveend', check); };
  }, [map, data]);

  const upload = async (file?: File) => {
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if (json.type !== 'FeatureCollection' || !Array.isArray(json.features)) throw new Error();
      uploaded.current = true;
      setData(json);
    } catch {
      setWarning('That file is not a GeoJSON FeatureCollection');
    }
  };

  return (
    <>
      <div className="fixed bottom-20 left-4 z-20 max-h-[55vh] overflow-y-auto rounded-xl plotu-floating p-2 text-xs text-[#111827]">
        <button type="button" className="font-semibold" aria-expanded={open} onClick={() => setOpen(!open)}>Map layers {open ? '▾' : '▸'}</button>
        {open && (
          <div className="mt-2 space-y-1.5">
            {near && <p role="alert" className="max-w-[12rem] text-amber-800">{near}</p>}
            {warning && (
              <p role="status" className="max-w-[12rem] text-amber-800">
                {warning} {warning.includes('busy') && <button type="button" className="underline" onClick={() => setRetry(retry + 1)}>Retry</button>}
              </p>
            )}
            {(Object.keys(KINDS) as Kind[]).map((k) => (
              <label key={k} className="flex items-center gap-2">
                <input type="checkbox" checked={!hidden.includes(k)} onChange={() => setHidden(hidden.includes(k) ? hidden.filter((h) => h !== k) : [...hidden, k])} />
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: KINDS[k][1] }} />{KINDS[k][0]}
              </label>
            ))}
            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Project status" className="w-full rounded border p-1">
              <option value="all">All projects</option><option value="proposed">Proposed</option><option value="construction">Under construction</option>
            </select>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Find name on screen" className="w-full rounded border p-1" />
            {found.map((f, i) => (
              <button key={i} type="button" className="block underline" onClick={() => map.flyTo({ center: turf.center(f as any).geometry.coordinates as [number, number], zoom: 14 })}>{String(f.properties?.name)}</button>
            ))}
            <button type="button" className="block font-semibold" onClick={() => saveViews([...views, { name: `Place ${views.length + 1}`, center: map.getCenter().toArray() as [number, number], zoom: map.getZoom() }])}>★ Save this place</button>
            {views.map((v, i) => (
              <div key={i} className="flex justify-between gap-3">
                <button type="button" className="underline" onClick={() => map.flyTo(v)}>{v.name}</button>
                <button type="button" aria-label={`Remove ${v.name}`} onClick={() => saveViews(views.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <p className="text-[#475569]">OpenStreetMap data. Zoom in close to see it. Not an official record.</p>
            {canUpload && <label className="block">Preview GeoJSON<input type="file" accept=".geojson,.json" className="block w-44" onChange={(e) => upload(e.target.files?.[0])} /></label>}
          </div>
        )}
      </div>
    </>
  );
}
