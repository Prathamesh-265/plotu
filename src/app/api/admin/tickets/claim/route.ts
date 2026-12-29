import { NextRequest, NextResponse } from 'next/server';
import { requireAdminMfa, AuthError } from '@/lib/security/auth';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logSecurityEvent } from '@/lib/security/audit';

/**
 * Atomically claims the next double-blind verification ticket (requires verifier/admin + AAL2 MFA).
 */
export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  try {
    const actor = await requireAdminMfa(['verifier', 'admin']);
    const supabase = await createServerSupabaseClient();

    const { data: ticketId, error } = await supabase.rpc('claim_next_verification_ticket');
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!ticketId) {
      return NextResponse.json({ ticket: null, message: 'No pending tickets in queue.' });
    }

    const admin = createAdminSupabaseClient();
    const { data: ticket } = await admin
      .from('verification_tickets')
      .select(
        `
        id, status, claimed_at, listing_id,
        listings (
          id, listing_code, slug, land_type, title_en, district, mandal, village,
          survey_or_lp_no, area_sqyd, seller_role, price_total_inr,
          seller_draft_geom, pin_geom
        )
      `
      )
      .eq('id', ticketId)
      .single();

    await logSecurityEvent({
      actorId: actor.userId,
      eventType: 'admin_ticket_claimed',
      resourceType: 'verification_ticket',
      resourceId: String(ticketId),
      outcome: 'allowed',
      clientIp,
    });

    return NextResponse.json({ ticket });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
