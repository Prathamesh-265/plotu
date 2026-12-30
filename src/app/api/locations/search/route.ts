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
  // Saved Telangana places that start with the query come first, then all-India results
  const first = local.filter((l) => l.name_en.toLowerCase().startsWith(lower));
  const india = await searchIndia(q);
  const rest = local.filter((l) => !first.includes(l));
  return NextResponse.json({ locations: [...first, ...india, ...rest].slice(0, 8) });
}

// PIN codes use Nominatim; names use Photon (its public server allows search-as-you-type, fair use)
async function searchIndia(q: string): Promise<TelanganaLocationHit[]> {
  const pin = /^\d{6}$/.test(q);
  const url = pin
    ? `https://nominatim.openstreetmap.org/search?format=geojson&addressdetails=1&countrycodes=in&postalcode=${q}`
    : `https://photon.komoot.io/api/?limit=10&lang=en&bbox=68,6,97.5,37.6&q=${encodeURIComponent(q)}`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'plotu (https://plotu.onrender.com)' }, signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } });
    if (!res.ok) return [];
    const { features = [] } = await res.json();
    return features
      .filter((f: any) => pin || f.properties.countrycode === 'IN')
      .slice(0, 6)
      .map((f: any, i: number) => {
        const p = f.properties;
        const name = pin ? `${q}, ${p.name ?? ''}` : p.name;
        const area = pin ? p.display_name : [p.county ?? p.city, p.state, p.postcode].filter(Boolean).join(', ');
        const type = p.osm_value ?? p.type;
        return {
          id: `geo-${i}-${f.geometry.coordinates.join('-')}`,
          name_en: name, name_te: name, location_type: 'place', district: area ?? '', mandal: null,
          lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
          zoom_level: type === 'state' ? 7 : type === 'city' ? 11 : 14,
        };
      });
  } catch {
    return [];
  }
}
