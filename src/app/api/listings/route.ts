import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { requireAuth, AuthError } from '@/lib/security/auth';
import { CreateListingSchema } from '@/lib/validation/schemas';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { hashIdentifier } from '@/lib/security/otp-limits';
import { logSecurityEvent } from '@/lib/security/audit';

function generateListingCode(): string {
  const token = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  return `PLTU-TS-${token}`;
}

function slugify(title: string, code: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 64);
  return `${base}-${code.toLowerCase()}`;
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  try {
    const actor = await requireAuth();
    // SRS role matrix: staff who screen listings cannot post them
    if (['verifier', 'admin'].includes(actor.role)) {
      return NextResponse.json({ error: 'Verifier and admin accounts cannot create listings.' }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    const parsed = CreateListingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;

    // Screening checks Telangana records only, so do not charge for land elsewhere
    const { lng, lat } = input.pin;
    if (
      process.env.PAID_SCREENING_ALL_INDIA !== 'true' &&
      input.service_code !== 'tier_1_free' &&
      (lng < 77.2 || lng > 81.4 || lat < 15.8 || lat > 19.95)
    ) {
      return NextResponse.json(
        { error: 'Paid screening is available in Telangana only. Choose the free listing.' },
        { status: 400 }
      );
    }
    const listingCode = generateListingCode();
    const slug = slugify(input.title_en, listingCode);

    const admin = createAdminSupabaseClient();

    // Insert listing — boundary_geom is strictly NULL; seller sketches NEVER write to boundary_geom
    const { data: created, error } = await admin
      .from('listings')
      .insert({
        listing_code: listingCode,
        slug,
        owner_id: actor.userId,
        land_type: input.land_type,
        title_en: input.title_en,
        title_te: input.title_te ?? null,
        district: input.district,
        mandal: input.mandal,
        village: input.village,
        corridor: input.corridor ?? input.mandal,
        survey_or_lp_no: input.survey_or_lp_no,
        venture_name: input.venture_name ?? null,
        area_sqyd: input.area_sqyd,
        price_total_inr: input.price_total_inr,
        dimensions_json: input.dimensions_json,
        road_width_ft: input.road_width_ft ?? null,
        road_frontage_ft: input.road_frontage_ft ?? null,
        is_corner: input.is_corner,
        attributes_json: input.attributes_json,
        pin_geom: `SRID=4326;POINT(${input.pin.lng} ${input.pin.lat})`,
        boundary_geom: null,
        boundary_tier: 'seller_sketch',
        farm_privacy_mode: input.land_type === 'farm_land' ? input.farm_privacy_mode : 'exact',
        seller_role: input.seller_role,
        // Direct Owner ✓ is granted ONLY after KYC Pattadar match in Verifier Workbench
        seller_badge: input.seller_role === 'developer' ? 'Developer' : 'Authorized Mediator',
        verification_status: 'unscreened',
        public_photo_urls: input.public_photo_urls,
        is_published: input.service_code === 'tier_1_free',
      })
      .select('id, listing_code, slug')
      .single();

    if (error || !created) {
      return NextResponse.json({ error: error?.message || 'Failed to create listing' }, { status: 400 });
    }

    // Validate and store optional seller draft polygon strictly in seller_draft_geom via ST_IsValid RPC
    if (input.seller_draft_geojson) {
      await admin.rpc('save_seller_draft_polygon', {
        p_listing_id: created.id,
        p_geojson: JSON.stringify(input.seller_draft_geojson),
      });
    }

    // Record standalone itemized DPDP Rules 2025 consents to immutable consent ledger
    const ipHash = hashIdentifier(clientIp);
    const ua = request.headers.get('user-agent') ?? null;
    const consentKeys = [
      'dpdp_kyc_screening',
      'dpdp_public_boundary_display',
      'dpdp_buyer_contact_sharing',
      'dpdp_owner_consent_video',
    ] as const;

    await admin.from('dpdp_consent_ledger').insert(
      consentKeys.map((key) => ({
        user_id: actor.userId,
        listing_id: created.id,
        consent_key: key,
        locale: input.dpdp_consents.locale,
        granted: true,
        ip_hash: ipHash,
        user_agent: ua,
      }))
    );

    await logSecurityEvent({
      actorId: actor.userId,
      eventType: 'listing_created',
      resourceType: 'listing',
      resourceId: created.id,
      outcome: 'allowed',
      clientIp,
      metadata: { service_code: input.service_code },
    });

    return NextResponse.json({ listing: created }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
