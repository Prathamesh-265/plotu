import { NextRequest, NextResponse } from 'next/server';
import { verifyRazorpaySignature } from '@/lib/security/webhooks';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logSecurityEvent } from '@/lib/security/audit';

/**
 * Cryptographically verified Razorpay webhook.
 * NEVER trusts client-side payment callbacks — creates verification ticket ONLY after valid HMAC-SHA256.
 */
export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  const rawBody = await request.text();
  const signature = request.headers.get('x-razorpay-signature');

  if (!verifyRazorpaySignature(rawBody, signature)) {
    await logSecurityEvent({
      eventType: 'razorpay_webhook_invalid_signature',
      resourceType: 'webhook',
      outcome: 'denied',
      clientIp,
    });
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  const event = JSON.parse(rawBody) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
        };
      };
    };
  };

  if (event.event !== 'payment.captured' && event.event !== 'order.paid') {
    return NextResponse.json({ ok: true, ignored: event.event });
  }

  const payment = event.payload?.payment?.entity;
  if (!payment?.order_id || !payment?.id) {
    return NextResponse.json({ error: 'Malformed Razorpay payload' }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data: order } = await admin
    .from('service_orders')
    .select('id, listing_id, status, amount_paise')
    .eq('razorpay_order_id', payment.order_id)
    .maybeSingle();

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  // Idempotency check
  if (order.status === 'paid') {
    return NextResponse.json({ ok: true, idempotent: true });
  }

  if (payment.amount && payment.amount !== order.amount_paise) {
    await logSecurityEvent({
      eventType: 'razorpay_amount_mismatch',
      resourceType: 'service_order',
      resourceId: order.id,
      outcome: 'denied',
      clientIp,
    });
    return NextResponse.json({ error: 'Amount mismatch' }, { status: 400 });
  }

  await admin
    .from('service_orders')
    .update({
      status: 'paid',
      razorpay_payment_id: payment.id,
      webhook_verified_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id);

  // Enqueue double-blind verification ticket
  await admin.from('verification_tickets').insert({
    listing_id: order.listing_id,
    order_id: order.id,
    status: 'queued',
  });

  await logSecurityEvent({
    eventType: 'razorpay_payment_verified_ticket_queued',
    resourceType: 'service_order',
    resourceId: order.id,
    outcome: 'allowed',
    clientIp,
  });

  return NextResponse.json({ ok: true });
}
