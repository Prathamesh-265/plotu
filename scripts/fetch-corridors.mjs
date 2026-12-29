// Downloads highway lines from OpenStreetMap: node scripts/fetch-corridors.mjs
import { writeFileSync } from 'node:fs';

const ref = (n) => `["ref"~"(^|;) ?NH ?${n}($|;)"]`;
// [display name, search aliases, OSM filter, bbox: south,west,north,east]
const CORRIDORS = [
  ['NH-44 Bangalore Highway', ['bangalore', 'bengaluru'], ref(44), '16.0,77.8,17.35,78.6'],
  ['Srisailam Highway', ['srisailam'], ref(765), '16.0,78.3,17.35,78.9'],
  ['Vijayawada Highway', ['vijayawada'], ref(65), '16.9,78.5,17.4,80.1'],
  ['Warangal Highway', ['warangal'], ref(163), '17.35,78.55,18.1,79.7'],
  ['Bijapur Highway', ['bijapur', 'vikarabad'], ref(163), '16.9,77.6,17.4,78.42'],
  ['Ratan Tata Greenfield Road', ['ratan tata'], '["name"~"Ratan Tata",i]', '16.8,78.2,17.4,78.8'],
];

const features = [];
for (const [name, aliases, filter, bbox] of CORRIDORS) {
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'plotu-corridor-import' },
    body: new URLSearchParams({ data: `[out:json][timeout:90];way["highway"]${filter}(${bbox});out geom;` }),
  });
  if (!res.ok) throw new Error(`${name}: OpenStreetMap returned ${res.status}. Wait a minute and retry.`);
  const lines = (await res.json()).elements
    .filter((w) => w.geometry?.length > 1)
    .map((w) => w.geometry.map((p) => [p.lon, p.lat]));
  console.log(`${name}: ${lines.length} road segments${lines.length ? '' : ' (NOT FOUND, skipped)'}`);
  if (lines.length) {
    features.push({ type: 'Feature', properties: { name, aliases }, geometry: { type: 'MultiLineString', coordinates: lines } });
  }
}
writeFileSync('public/corridors.geojson', JSON.stringify({ type: 'FeatureCollection', features }));
console.log('Saved public/corridors.geojson');
