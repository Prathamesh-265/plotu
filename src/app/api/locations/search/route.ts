import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { checkSlidingRateLimit } from '@/lib/security/rate-limit';
import { FALLBACK_TELANGANA_LOCATIONS, type TelanganaLocationHit } from '@/lib/data/listings';

const QuerySchema = z.object({
  q: z.string().trim().min(1).max(80),
});

export async function GET(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  const rate = checkSlidingRateLimit(`locsearch:${clientIp}`, 90, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: 'Too many search requests' }, { status: 429 });
  }

  const parsed = QuerySchema.safeParse({ q: request.nextUrl.searchParams.get('q') ?? '' });
  if (!parsed.success) {
    return NextResponse.json({ locations: [] });
  }

  const q = parsed.data.q;

  let local: TelanganaLocationHit[] = [];
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data, error } = await supabase.rpc('search_telangana_locations', {
        p_query: q,
        p_limit: 8,
      });
      if (!error && data) local = data;
    } catch {
      // Fallback to local Telangana catalog
    }
  }

  const lower = q.toLowerCase();
  if (!local.length) local = FALLBACK_TELANGANA_LOCATIONS.filter((l) => l.name_en.toLowerCase().includes(lower));
  // Places starting with the typed text come first, then OpenStreetMap results, then other saved matches
  const first = local.filter((l) => l.name_en.toLowerCase().startsWith(lower));
  const enter = request.nextUrl.searchParams.get('enter') === '1';
  let osm = await searchPhoton(q);
  // Nominatim does not allow search-as-you-type, so it is asked only when the user presses Enter
  if (!osm.length && enter) osm = await searchNominatim(q);
  const rest = local.filter((l) => !first.includes(l));
  return NextResponse.json({ locations: [...first, ...osm, ...rest].slice(0, 8) });
}

const HEADERS = { 'User-Agent': 'plotu (https://plotu.onrender.com)' };

function hit(name: string, area: string, lng: number, lat: number, type: string): TelanganaLocationHit {
  return {
    id: `osm-${lng}-${lat}-${name}`, name_en: name, name_te: name, location_type: 'place', district: area, mandal: null,
    lng, lat, zoom_level: type === 'city' ? 11.5 : type === 'town' ? 13 : 15,
  };
}

async function searchPhoton(q: string): Promise<TelanganaLocationHit[]> {
  try {
    const res = await fetch(`https://photon.komoot.io/api/?limit=10&lang=en&lat=17.4&lon=78.47&bbox=77.2,15.8,81.35,19.95&q=${encodeURIComponent(q)}`, { headers: HEADERS, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const { features = [] } = await res.json();
    return features
      .filter((f: any) => f.properties.state === 'Telangana' && f.properties.name)
      .slice(0, 6)
      .map((f: any) => {
        const p = f.properties;
        const [lng, lat] = f.geometry.coordinates;
        return hit(p.name, [p.district ?? p.city, p.county, p.postcode].filter(Boolean).join(', '), lng, lat, p.osm_value);
      });
  } catch {
    return [];
  }
}

async function searchNominatim(q: string): Promise<TelanganaLocationHit[]> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=6&q=${encodeURIComponent(`${q}, Telangana`)}`, { headers: HEADERS, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const rows: any[] = await res.json();
    return rows
      .filter((r) => r.display_name.includes('Telangana'))
      .map((r) => hit(r.name || q, r.display_name, Number(r.lon), Number(r.lat), r.addresstype));
  } catch {
    return [];
  }
}
