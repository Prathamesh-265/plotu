import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { checkSlidingRateLimit } from '@/lib/security/rate-limit';
import { FALLBACK_TELANGANA_LOCATIONS } from '@/lib/data/listings';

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

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data, error } = await supabase.rpc('search_telangana_locations', {
        p_query: q,
        p_limit: 8,
      });
      if (!error && data) {
        return NextResponse.json({ locations: data });
      }
    } catch {
      // Fallback to local Telangana catalog
    }
  }

  const lower = q.toLowerCase();
  const matches = FALLBACK_TELANGANA_LOCATIONS.filter(
    (loc) =>
      loc.name_en.toLowerCase().includes(lower) ||
      loc.name_te.includes(q) ||
      loc.district.toLowerCase().includes(lower) ||
      (loc.mandal && loc.mandal.toLowerCase().includes(lower))
  ).slice(0, 8);

  return NextResponse.json({ locations: matches });
}
