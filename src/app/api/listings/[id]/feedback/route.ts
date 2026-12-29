import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth, AuthError } from '@/lib/security/auth';
import { AvailabilityFeedbackSchema } from '@/lib/validation/schemas';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const IdSchema = z.string().uuid();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuth();
    const { id } = await context.params;
    if (!IdSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Invalid listing ID' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = AvailabilityFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid feedback payload' }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const { data: unlock } = await admin
      .from('contact_unlocks')
      .select('id')
      .eq('listing_id', id)
      .eq('buyer_id', actor.userId)
      .order('unlocked_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!unlock) {
      return NextResponse.json(
        { error: 'Unlock contact details before submitting post-call availability feedback.' },
        { status: 403 }
      );
    }

    await admin
      .from('contact_unlocks')
      .update({
        availability_feedback: parsed.data.availability_feedback,
        feedback_notes: parsed.data.feedback_notes ?? null,
        feedback_at: new Date().toISOString(),
      })
      .eq('id', unlock.id);

    if (parsed.data.availability_feedback === 'available') {
      await admin
        .from('listings')
        .update({ freshness_verified_at: new Date().toISOString(), is_stale: false })
        .eq('id', id);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
