import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { requireAuth, AuthError } from '@/lib/security/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logSecurityEvent } from '@/lib/security/audit';

const VerifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(6).max(80),
  razorpay_payment_id: z.string().min(6).max(80),
  razorpay_signature: z.string().min(32).max(128),
});

/**
 * Cryptographic server-side verification of Razorpay Checkout payment signature:
 * HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)
 * Never trusts unverified client callbacks; verifies order ownership & idempotency.
 */
export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  try {
    const actor = await requireAuth();
    const body = await request.json().catch(() => null);
    const parsed = VerifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payment verification payload' }, { status: 400 });
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      return NextResponse.json({ error: 'Payment gateway not configured' }, { status: 503 });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;

    // Constant-time HMAC-SHA256 verification
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(razorpay_signature.trim(), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      await logSecurityEvent({
        actorId: actor.userId,
        eventType: 'razorpay_signature_tampering_detected',
        resourceType: 'service_order',
        resourceId: razorpay_order_id,
        outcome: 'denied',
        clientIp,
      });
      return NextResponse.json({ error: 'Invalid Razorpay signature' }, { status: 401 });
    }

    const admin = createAdminSupabaseClient();
    const { data: order } = await admin
      .from('service_orders')
      .select('id, listing_id, user_id, status')
      .eq('razorpay_order_id', razorpay_order_id)
      .maybeSingle();

    if (!order || order.user_id !== actor.userId) {
      return NextResponse.json({ error: 'Order not found for this account' }, { status: 404 });
    }

    if (order.status !== 'paid') {
      await admin
        .from('service_orders')
        .update({
          status: 'paid',
          razorpay_payment_id,
          webhook_verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', order.id);

      // Idempotent ticket creation (only if webhook hasn't already created one)
      const { data: existingTicket } = await admin
        .from('verification_tickets')
        .select('id')
        .eq('order_id', order.id)
        .maybeSingle();

      if (!existingTicket) {
        await admin.from('verification_tickets').insert({
          listing_id: order.listing_id,
          order_id: order.id,
          status: 'queued',
        });
      }
    }

    await logSecurityEvent({
      actorId: actor.userId,
      eventType: 'razorpay_checkout_verified',
      resourceType: 'service_order',
      resourceId: order.id,
      outcome: 'allowed',
      clientIp,
    });

    return NextResponse.json({ ok: true, orderId: order.id, status: 'paid' });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
