import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { checkSlidingRateLimit } from '@/lib/security/rate-limit';

const Query = z.object({ lng: z.coerce.number().min(76).max(82), lat: z.coerce.number().min(15).max(20.5) });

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
  return NextResponse.json({ location: best });
}
