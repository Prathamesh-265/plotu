import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminMfa, AuthError } from '@/lib/security/auth';
import { VerifierDecisionSchema } from '@/lib/validation/schemas';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logVerificationAudit } from '@/lib/security/audit';

const IdSchema = z.string().uuid();

/**
 * Completes a Tier 2 screening ticket:
 * - Requires AAL2 MFA verifier/admin + mandatory Proof-of-Check upload
 * - Grants 'Direct Owner ✓' ONLY when seller_role='direct_owner' AND pattadar_name_match=true
 * - Writes refined indicative GeoJSON polygon to boundary_geom
 * - Logs every mutation to append-only immutable verification_audit_logs
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  try {
    const actor = await requireAdminMfa(['verifier', 'admin']);
    const { id: ticketId } = await context.params;
    if (!IdSchema.safeParse(ticketId).success) {
      return NextResponse.json({ error: 'Invalid ticket ID' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = VerifierDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: ticket } = await admin
      .from('verification_tickets')
      .select('id, listing_id, claimed_by, listings(seller_role)')
      .eq('id', ticketId)
      .maybeSingle();

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }
    if (actor.role !== 'admin' && ticket.claimed_by !== actor.userId) {
      return NextResponse.json({ error: 'Ticket is not claimed by you' }, { status: 403 });
    }

    const listingMeta = Array.isArray(ticket.listings) ? ticket.listings[0] : ticket.listings;
    const sellerRole = (listingMeta as { seller_role?: string } | null)?.seller_role;

    const sellerBadge =
      sellerRole === 'direct_owner' && d.pattadar_name_match
        ? 'Direct Owner ✓'
        : sellerRole === 'developer'
        ? 'Developer'
        : 'Authorized Mediator';

    const shouldPublish = d.decision === 'approve_publish';
    const nowIso = new Date().toISOString();

    // Each proof must be a checked upload belonging to this listing
    const { data: proofs } = await admin
      .from('listing_documents')
      .select('storage_path')
      .eq('listing_id', ticket.listing_id)
      .eq('doc_type', 'proof_of_check')
      .in('storage_path', d.proof_of_check_paths);
    if ((proofs?.length ?? 0) !== d.proof_of_check_paths.length) {
      return NextResponse.json({ error: 'Proof-of-check file not found for this listing' }, { status: 400 });
    }

    const updatePayload: Record<string, unknown> = {
      verification_status: d.verification_status,
      scorecard_json: d.scorecard_json,
      seller_badge: sellerBadge,
      screened_at: nowIso,
      boundary_tier: d.verified_boundary_geojson ? 'indicative_satellite' : 'seller_sketch',
      is_published: shouldPublish,
      updated_at: nowIso,
    };

    if (d.verified_boundary_geojson) {
      // Convert GeoJSON polygon coordinates to WKT for PostGIS boundary_geom
      const ring = d.verified_boundary_geojson.coordinates[0]!;
      const wkt = `SRID=4326;POLYGON((${ring.map(([lng, lat]) => `${lng} ${lat}`).join(', ')}))`;
      updatePayload.boundary_geom = wkt;
    }

    await admin.from('listings').update(updatePayload).eq('id', ticket.listing_id);

    await admin
      .from('verification_tickets')
      .update({
        status: shouldPublish ? 'completed' : 'report_only_delivered',
        pattadar_name_match: d.pattadar_name_match,
        proof_of_check_paths: d.proof_of_check_paths,
        verifier_area_variance_pct: d.verifier_area_variance_pct ?? null,
        decision_notes: d.decision_notes,
        completed_at: nowIso,
      })
      .eq('id', ticketId);

    await logVerificationAudit({
      ticketId,
      listingId: ticket.listing_id,
      actorId: actor.userId,
      actorRole: actor.role,
      action: shouldPublish ? 'approve_generate_pdf_publish' : 'deliver_screening_report_only',
      clientIp,
      metadata: {
        verification_status: d.verification_status,
        pattadar_name_match: d.pattadar_name_match,
        seller_badge: sellerBadge,
        proof_count: d.proof_of_check_paths.length,
        variance_pct: d.verifier_area_variance_pct ?? null,
      },
    });

    return NextResponse.json({
      ok: true,
      landCardPdfUrl: `/api/listings/${ticket.listing_id}/land-card-pdf`,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
