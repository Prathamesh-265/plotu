import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminMfa, AuthError } from '@/lib/security/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logSecurityEvent } from '@/lib/security/audit';

const IdSchema = z.string().uuid();
const SIGNED_URL_EXPIRY_SEC = 240; // Strictly under 5 minutes (4 minutes)

/**
 * Serves private KYC / Passbook / EC / LP / Consent Video docs to the assigned MFA verifier
 * ONLY via short-lived signed URLs (< 5 minutes).
 */
export async function GET(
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

    const admin = createAdminSupabaseClient();
    const { data: ticket } = await admin
      .from('verification_tickets')
      .select('id, listing_id, claimed_by')
      .eq('id', ticketId)
      .maybeSingle();

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    if (actor.role !== 'admin' && ticket.claimed_by !== actor.userId) {
      return NextResponse.json(
        { error: 'Forbidden: ticket is not claimed by you.' },
        { status: 403 }
      );
    }

    const { data: docs } = await admin
      .from('listing_documents')
      .select('id, doc_type, bucket_id, storage_path, mime_type, size_bytes, created_at')
      .eq('listing_id', ticket.listing_id)
      .is('purged_at', null);

    const signedDocs = await Promise.all(
      (docs ?? []).map(async (d) => {
        const { data: signed } = await admin.storage
          .from(d.bucket_id)
          .createSignedUrl(d.storage_path, SIGNED_URL_EXPIRY_SEC);
        return {
          id: d.id,
          doc_type: d.doc_type,
          mime_type: d.mime_type,
          size_bytes: d.size_bytes,
          signed_url: signed?.signedUrl ?? null,
          expires_in_sec: SIGNED_URL_EXPIRY_SEC,
        };
      })
    );

    await logSecurityEvent({
      actorId: actor.userId,
      eventType: 'verifier_signed_docs_issued',
      resourceType: 'verification_ticket',
      resourceId: ticketId,
      outcome: 'allowed',
      clientIp,
      metadata: { doc_count: signedDocs.length, expiry_sec: SIGNED_URL_EXPIRY_SEC },
    });

    return NextResponse.json({ documents: signedDocs });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
