import { lineString, point, pointToLineDistance } from '@turf/turf';

export type Corridor = GeoJSON.Feature<GeoJSON.MultiLineString, { name: string; aliases: string[] }>;

export async function findCorridor(query: string): Promise<Corridor | null> {
  const res = await fetch('/corridors.geojson').catch(() => null);
  if (!res?.ok) return null;
  const { features } = (await res.json()) as { features: Corridor[] };
  const q = query.toLowerCase();
  return features.find((f) => f.properties.aliases.some((a) => q.includes(a))) ?? null;
}

export const isWithin1km = (pin: { lng: number; lat: number }, corridor: Corridor) =>
  corridor.geometry.coordinates.some(
    (line) => pointToLineDistance(point([pin.lng, pin.lat]), lineString(line), { units: 'meters' }) <= 1000
  );
