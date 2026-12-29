import { NextRequest, NextResponse } from 'next/server';
import { VerifyOtpSchema } from '@/lib/validation/schemas';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = VerifyOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid phone number or 6-digit OTP.' }, { status: 400 });
  }

  const { phoneE164, token } = parsed.data;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.verifyOtp({
    phone: phoneE164,
    token,
    type: 'sms',
  });

  if (error || !data.user) {
    return NextResponse.json({ error: 'Invalid or expired OTP.' }, { status: 401 });
  }

  // Upsert protected public.users record (never elevates role)
  const admin = createAdminSupabaseClient();
  await admin.from('users').upsert(
    {
      id: data.user.id,
      phone_e164: phoneE164,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );

  return NextResponse.json({ ok: true, userId: data.user.id });
}
