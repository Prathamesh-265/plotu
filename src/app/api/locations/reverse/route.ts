import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { checkSlidingRateLimit } from '@/lib/security/rate-limit';

const Query = z.object({ lng: z.coerce.number().min(68).max(97.5), lat: z.coerce.number().min(6).max(37.6) });

/** Nearest catalogued village to the pin (approximate: centroids, not village boundaries). */
export async function GET(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  if (!checkSlidingRateLimit(`reverse:${ip}`, 60, 60_000).allowed) {
    return NextResponse.json({ location: null }, { status: 429 });
  }
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ location: null });
  const { lng, lat } = parsed.data;

  const { data } = await createAdminSupabaseClient()
    .from('telangana_locations')
    .select('name_en, district, mandal, centroid')
    .eq('location_type', 'village');

  let best: { village: string; district: string; mandal: string | null } | null = null;
  let bestKm = 5; // farther than this, suggest nothing
  for (const row of data ?? []) {
    const [x, y] = (row.centroid as { coordinates: [number, number] }).coordinates;
    const km = Math.hypot((x - lng) * 106, (y - lat) * 111); // km per degree at ~17°N
    if (km < bestKm) {
      bestKm = km;
      best = { village: row.name_en, district: row.district, mandal: row.mandal };
    }
  }
  if (best) return NextResponse.json({ location: best });

  // Outside the saved Telangana villages: ask Photon (OpenStreetMap)
  const res = await fetch(`https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}&lang=en`, { signal: AbortSignal.timeout(4000) }).catch(() => null);
  const place = res?.ok ? (await res.json()).features?.[0]?.properties : null;
  return NextResponse.json({
    location: place?.countrycode === 'IN'
      ? { village: place.city ?? place.district ?? place.name, district: place.county ?? place.state, mandal: null }
      : null,
  });
}
