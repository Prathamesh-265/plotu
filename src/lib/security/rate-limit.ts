import 'server-only';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const memoryWindow = new Map<string, { count: number; resetAt: number }>();

/**
 * Lightweight sliding-window rate limiter for viewport discovery & autocomplete endpoints.
 */
export function checkSlidingRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = memoryWindow.get(key);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    memoryWindow.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: maxRequests - 1, resetAt };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return { allowed: true, remaining: maxRequests - existing.count, resetAt: existing.resetAt };
}

/**
 * Clamps bounding box span to prevent bulk state-wide coordinate scraping.
 */
export function clampViewportBbox(
  minLng: number,
  minLat: number,
  maxLng: number,
  maxLat: number,
  maxSpanDeg = 3.5
) {
  const centerLng = (minLng + maxLng) / 2;
  const centerLat = (minLat + maxLat) / 2;
  return {
    minLng: Math.max(minLng, centerLng - maxSpanDeg / 2),
    maxLng: Math.min(maxLng, centerLng + maxSpanDeg / 2),
    minLat: Math.max(minLat, centerLat - maxSpanDeg / 2),
    maxLat: Math.min(maxLat, centerLat + maxSpanDeg / 2),
  };
}

/**
 * Enforces buyer contact unlock cap of 15/day per OTP-verified user.
 */
export async function checkBuyerUnlockQuota(buyerId: string): Promise<{
  allowed: boolean;
  usedToday: number;
  limit: number;
}> {
  const limit = 15;
  const admin = createAdminSupabaseClient();
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { count } = await admin
    .from('contact_unlocks')
    .select('id', { count: 'exact', head: true })
    .eq('buyer_id', buyerId)
    .gte('unlocked_at', since24h);

  const usedToday = count ?? 0;
  return { allowed: usedToday < limit, usedToday, limit };
}
