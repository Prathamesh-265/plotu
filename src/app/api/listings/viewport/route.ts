import { NextRequest, NextResponse } from 'next/server';
import { ViewportQuerySchema } from '@/lib/validation/schemas';
import { checkSlidingRateLimit, clampViewportBbox } from '@/lib/security/rate-limit';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { FALLBACK_LISTINGS, type PublicListing } from '@/lib/data/listings';

export async function GET(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  const rate = checkSlidingRateLimit(`viewport:${clientIp}`, 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded for map viewport queries. Please slow down.' },
      { status: 429, headers: { 'Retry-After': '15' } }
    );
  }

  const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = ViewportQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid viewport query parameters', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const q = parsed.data;
  const clamped = clampViewportBbox(q.minLng, q.minLat, q.maxLng, q.maxLat, 3.5);

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data, error } = await supabase.rpc('get_listings_in_viewport', {
        min_lng: clamped.minLng,
        min_lat: clamped.minLat,
        max_lng: clamped.maxLng,
        max_lat: clamped.maxLat,
        p_zoom: q.zoom,
        p_land_type: q.landType ?? null,
        p_min_price_total: q.minPriceTotal ?? null,
        p_max_price_total: q.maxPriceTotal ?? null,
        p_min_area_sqyd: q.minAreaSqyd ?? null,
        p_max_area_sqyd: q.maxAreaSqyd ?? null,
        p_screened_only: q.screenedOnly,
      });

      if (!error && data) {
        // Unit-price filters are applied to the rows the viewport query returned
        let result = data;
        if (q.minPerAcre || q.maxPerAcre || q.minPerSqyd || q.maxPerSqyd) {
          const list = (data.listings as PublicListing[]).filter(
            (i) =>
              i.price_per_acre_inr >= (q.minPerAcre ?? 0) &&
              i.price_per_acre_inr <= (q.maxPerAcre ?? Infinity) &&
              i.price_per_sqyd_inr >= (q.minPerSqyd ?? 0) &&
              i.price_per_sqyd_inr <= (q.maxPerSqyd ?? Infinity)
          );
          const range = (values: number[], pick: (...n: number[]) => number) =>
            values.length ? pick(...values) : null;
          const total = list.map((i) => i.price_total_inr);
          const acre = list.filter((i) => i.land_type === 'farm_land').map((i) => i.price_per_acre_inr);
          const yard = list.filter((i) => i.land_type === 'open_plot').map((i) => i.price_per_sqyd_inr);
          result = {
            listings: list,
            summary: {
              ...data.summary,
              count: list.length,
              screened_count: list.filter((i) =>
                ['docs_screened_pass', 'docs_screened_caution'].includes(i.verification_status)
              ).length,
              min_price_total_inr: range(total, Math.min),
              max_price_total_inr: range(total, Math.max),
              min_price_per_acre_inr: range(acre, Math.min),
              max_price_per_acre_inr: range(acre, Math.max),
              min_price_per_sqyd_inr: range(yard, Math.min),
              max_price_per_sqyd_inr: range(yard, Math.max),
            },
          };
        }
        return NextResponse.json(result, {
          headers: { 'Cache-Control': 'public, max-age=15, stale-while-revalidate=30' },
        });
      }
    } catch {
      // Fallback gracefully when local dev has no active Supabase instance
    }
  }

  // Deterministic in-memory fallback filtered by clamped bbox + active filters
  const filtered = FALLBACK_LISTINGS.filter((item) => {
    const inBbox =
      item.pin.lng >= clamped.minLng &&
      item.pin.lng <= clamped.maxLng &&
      item.pin.lat >= clamped.minLat &&
      item.pin.lat <= clamped.maxLat;
    if (!inBbox) return false;
    if (q.landType && item.land_type !== q.landType) return false;
    if (q.minPriceTotal && item.price_total_inr < q.minPriceTotal) return false;
    if (q.maxPriceTotal && item.price_total_inr > q.maxPriceTotal) return false;
    if (q.minAreaSqyd && item.area_sqyd < q.minAreaSqyd) return false;
    if (q.maxAreaSqyd && item.area_sqyd > q.maxAreaSqyd) return false;
    if (
      q.screenedOnly &&
      !['docs_screened_pass', 'docs_screened_caution'].includes(item.verification_status)
    ) {
      return false;
    }
    return true;
  });

  const farms = filtered.filter((i) => i.land_type === 'farm_land');
  const plots = filtered.filter((i) => i.land_type === 'open_plot');

  return NextResponse.json({
    listings: filtered,
    summary: {
      count: filtered.length,
      screened_count: filtered.filter((i) =>
        ['docs_screened_pass', 'docs_screened_caution'].includes(i.verification_status)
      ).length,
      min_price_total_inr: filtered.length
        ? Math.min(...filtered.map((i) => i.price_total_inr))
        : null,
      max_price_total_inr: filtered.length
        ? Math.max(...filtered.map((i) => i.price_total_inr))
        : null,
      min_price_per_acre_inr: farms.length
        ? Math.min(...farms.map((i) => i.price_per_acre_inr))
        : null,
      max_price_per_acre_inr: farms.length
        ? Math.max(...farms.map((i) => i.price_per_acre_inr))
        : null,
      min_price_per_sqyd_inr: plots.length
        ? Math.min(...plots.map((i) => i.price_per_sqyd_inr))
        : null,
      max_price_per_sqyd_inr: plots.length
        ? Math.max(...plots.map((i) => i.price_per_sqyd_inr))
        : null,
      zoom: q.zoom,
    },
  });
}
