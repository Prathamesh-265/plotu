import { NextRequest, NextResponse } from 'next/server';
import { checkSlidingRateLimit } from '@/lib/security/rate-limit';

// Real roads, road projects, water and industrial areas from OpenStreetMap (Overpass API)
export async function GET(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  if (!checkSlidingRateLimit(`mapdata:${ip}`, 30, 60_000).allowed) {
    return NextResponse.json({ error: 'Too many requests. Wait a minute.' }, { status: 429 });
  }
  const [w = NaN, s = NaN, e = NaN, n = NaN] = (req.nextUrl.searchParams.get('bbox') ?? '').split(',').map(Number);
  if (!(e - w > 0 && e - w <= 0.8 && n - s > 0 && n - s <= 0.8)) {
    return NextResponse.json({ error: 'Zoom in more' }, { status: 400 });
  }
  const box = [s, w, n, e].map((v) => v.toFixed(2)).join(',');
  const query = `[out:json][timeout:20];(way["natural"="water"](${box});way["landuse"="industrial"](${box});way["highway"~"^(motorway|trunk|construction|proposed)$"](${box}););out geom 1500;`;
  try {
    // The public servers are often busy, so a second one is tried before giving up
    let res: Response | null = null;
    for (const server of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
      res = await fetch(`${server}?data=${encodeURIComponent(query)}`, {
        headers: { 'User-Agent': 'plotu (https://plotu.onrender.com)' },
        signal: AbortSignal.timeout(12000),
        next: { revalidate: 86400 },
      }).catch(() => null);
      if (res?.ok) break;
    }
    if (!res?.ok) throw new Error('busy');
    const { elements = [] } = await res.json();
    const features = elements
      .filter((e: any) => e.geometry?.length > 1)
      .map((e: any) => {
        const t = e.tags ?? {};
        const line = e.geometry.map((p: any) => [p.lon, p.lat]);
        const project = t.highway === 'construction' || t.highway === 'proposed';
        const layer = t.highway ? (project ? 'project' : 'road') : t.natural === 'water' ? 'water' : 'industrial';
        const closed = !t.highway && line.length > 3 && String(line[0]) === String(line[line.length - 1]);
        return {
          type: 'Feature',
          properties: {
            layer,
            ...(t.highway && { road_class: t.highway }),
            name: t.name ?? t.ref ?? 'Unnamed',
            ...(t.ref && { route: t.ref }),
            ...(t.lanes && { lanes: t.lanes }),
            ...(project && { status: t.highway }),
            source: 'OpenStreetMap',
          },
          geometry: closed ? { type: 'Polygon', coordinates: [line] } : { type: 'LineString', coordinates: line },
        };
      });
    return NextResponse.json({ type: 'FeatureCollection', features });
  } catch {
    return NextResponse.json({ error: 'Map data is busy, try again' }, { status: 502 });
  }
}
