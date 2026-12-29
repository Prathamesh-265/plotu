import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/security/auth';
import { DpdpRequestSchema } from '@/lib/validation/schemas';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logSecurityEvent } from '@/lib/security/audit';

/**
 * Self-serve DPDP Rules 2025 Data Principal Export & Deletion Request Route.
 */
export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  try {
    const actor = await requireAuth();
    const body = await request.json().catch(() => null);
    const parsed = DpdpRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid DPDP request payload' }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const nowIso = new Date().toISOString();

    if (parsed.data.request_type === 'export') {
      await admin
        .from('users')
        .update({ dpdp_export_requested_at: nowIso })
        .eq('id', actor.userId);

      const [{ data: profile }, { data: consents }, { data: listings }] = await Promise.all([
        admin.from('users').select('id, phone_e164, full_name, role, created_at').eq('id', actor.userId).maybeSingle(),
        admin.from('dpdp_consent_ledger').select('*').eq('user_id', actor.userId),
        admin.from('listings').select('listing_code, title_en, district, mandal, village, created_at').eq('owner_id', actor.userId),
      ]);

      await logSecurityEvent({
        actorId: actor.userId,
        eventType: 'dpdp_data_export',
        resourceType: 'user',
        resourceId: actor.userId,
        outcome: 'allowed',
        clientIp,
      });

      return NextResponse.json({
        exported_at: nowIso,
        compliance: 'DPDP Rules 2025',
        profile,
        consents: consents ?? [],
        listings: listings ?? [],
      });
    }

    // Deletion request: mark user & schedule immediate raw KYC purge
    await admin
      .from('users')
      .update({ dpdp_deletion_requested_at: nowIso })
      .eq('id', actor.userId);

    await admin
      .from('listing_documents')
      .update({ purge_after: nowIso })
      .eq('uploaded_by', actor.userId)
      .eq('is_raw_kyc', true);

    await logSecurityEvent({
      actorId: actor.userId,
      eventType: 'dpdp_deletion_requested',
      resourceType: 'user',
      resourceId: actor.userId,
      outcome: 'allowed',
      clientIp,
      metadata: { reason: parsed.data.reason ?? 'user_requested' },
    });

    return NextResponse.json({
      ok: true,
      message: 'Your DPDP 2025 deletion request is recorded. Raw KYC documents are queued for immediate purge.',
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
