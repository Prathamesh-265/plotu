import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth, AuthError } from '@/lib/security/auth';
import { checkBuyerUnlockQuota } from '@/lib/security/rate-limit';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logSecurityEvent } from '@/lib/security/audit';

const IdSchema = z.string().uuid();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  try {
    const actor = await requireAuth();
    const { id } = await context.params;
    if (!IdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Invalid listing ID' }, { status: 400 });
    }

    const quota = await checkBuyerUnlockQuota(actor.userId);
    if (!quota.allowed) {
      await logSecurityEvent({
        actorId: actor.userId,
        eventType: 'contact_unlock_cap_reached',
        resourceType: 'listing',
        resourceId: id,
        outcome: 'rate_limited',
        clientIp,
      });
      return NextResponse.json(
        { error: 'Daily contact unlock limit (15/day) reached. Try again tomorrow.' },
        { status: 429 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { data: listing, error } = await admin
      .from('listings')
      .select(
        'id, listing_code, title_en, village, mandal, district, verification_status, owner_id, users!listings_owner_id_fkey(phone_e164)'
      )
      .eq('id', id)
      .eq('is_published', true)
      .maybeSingle();

    if (error || !listing) {
      return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    }

    const owner = Array.isArray(listing.users) ? listing.users[0] : listing.users;
    const sellerPhone = (owner as { phone_e164?: string } | null)?.phone_e164;
    if (!sellerPhone) {
      // Never invent a number, and do not use up the buyer's daily quota
      return NextResponse.json({ error: 'This seller has no phone number on file yet.' }, { status: 409 });
    }

    await admin.from('contact_unlocks').insert({
      listing_id: id,
      buyer_id: actor.userId,
    });

    const waText = encodeURIComponent(
      `Hi, I saw your parcel ${listing.listing_code} (${listing.title_en}) on Plotu (plotu.in). Is it still available?`
    );

    const isUnverified = listing.verification_status === 'unscreened';
    const mapsQuery = isUnverified
      ? `${listing.village}, ${listing.mandal}, ${listing.district}, Telangana`
      : `Telangana ${listing.listing_code} ${listing.village}`;

    await logSecurityEvent({
      actorId: actor.userId,
      eventType: 'contact_unlocked',
      resourceType: 'listing',
      resourceId: id,
      outcome: 'allowed',
      clientIp,
      metadata: { location_mode: isUnverified ? 'buffer_500m' : 'exact' },
    });

    return NextResponse.json({
      seller_phone_e164: sellerPhone,
      whatsapp_url: `https://wa.me/${sellerPhone.replace('+', '')}?text=${waText}`,
      location_mode: isUnverified ? 'buffer_500m' : 'exact',
      location_notice: isUnverified
        ? 'Unverified parcel: exact pin is withheld. Approximate village/500m buffer area provided.'
        : 'Verified parcel: exact location unlocked.',
      google_maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`,
      unlocks_remaining_today: Math.max(0, quota.limit - (quota.usedToday + 1)),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
