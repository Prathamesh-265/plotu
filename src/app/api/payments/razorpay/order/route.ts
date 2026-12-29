import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth, verifyListingOwnership, AuthError } from '@/lib/security/auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const OrderRequestSchema = z.object({
  listing_id: z.string().uuid(),
  service_code: z.string().min(3).max(64),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireAuth();
    const body = await request.json().catch(() => null);
    const parsed = OrderRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid order request' }, { status: 400 });
    }

    const { listing_id, service_code } = parsed.data;
    await verifyListingOwnership(listing_id, actor);

    const admin = createAdminSupabaseClient();

    // Always resolve authoritative price from server-side service_catalog (never trust client amount)
    const { data: catalog } = await admin
      .from('service_catalog')
      .select('code, price_paise, currency, is_active')
      .eq('code', service_code)
      .eq('is_active', true)
      .maybeSingle();

    if (!catalog || catalog.price_paise <= 0) {
      return NextResponse.json({ error: 'Selected paid service tier is unavailable' }, { status: 400 });
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    let razorpayOrderId = `order_local_${Date.now()}`;

    if (keyId && keySecret) {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: catalog.price_paise,
          currency: catalog.currency,
          receipt: `plotu_${listing_id.slice(0, 8)}`,
          notes: { listing_id, service_code },
        }),
      });
      if (!rzpRes.ok) {
        return NextResponse.json({ error: 'Razorpay order creation failed' }, { status: 502 });
      }
      const rzpOrder = (await rzpRes.json()) as { id: string };
      razorpayOrderId = rzpOrder.id;
    }

    const { data: order, error } = await admin
      .from('service_orders')
      .insert({
        listing_id,
        user_id: actor.userId,
        service_code: catalog.code,
        amount_paise: catalog.price_paise,
        currency: catalog.currency,
        razorpay_order_id: razorpayOrderId,
        status: 'created',
      })
      .select('id, razorpay_order_id, amount_paise, currency')
      .single();

    if (error || !order) {
      return NextResponse.json({ error: 'Failed to record order' }, { status: 500 });
    }

    return NextResponse.json({
      order,
      razorpayKeyId: keyId ?? null,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
