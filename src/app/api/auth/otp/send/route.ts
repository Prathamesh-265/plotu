import { NextRequest, NextResponse } from 'next/server';
import { SendOtpSchema } from '@/lib/validation/schemas';
import {
  verifyTurnstileToken,
  checkAndRecordOtpRateLimit,
  isValidIndianPhoneE164,
} from '@/lib/security/turnstile';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { logSecurityEvent } from '@/lib/security/audit';

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  const body = await request.json().catch(() => null);
  const parsed = SendOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Valid Indian +91 mobile number and CAPTCHA token required.' },
      { status: 400 }
    );
  }

  const { phoneE164, turnstileToken } = parsed.data;
  if (!isValidIndianPhoneE164(phoneE164)) {
    return NextResponse.json({ error: 'Only Indian +91 numbers are supported.' }, { status: 400 });
  }

  const captchaOk = await verifyTurnstileToken(turnstileToken, clientIp);
  if (!captchaOk) {
    await logSecurityEvent({
      eventType: 'otp_turnstile_failed',
      resourceType: 'auth_otp',
      outcome: 'denied',
      clientIp,
    });
    return NextResponse.json({ error: 'CAPTCHA verification failed.' }, { status: 403 });
  }

  const quota = await checkAndRecordOtpRateLimit(phoneE164, clientIp);
  if (!quota.allowed) {
    await logSecurityEvent({
      eventType: 'otp_rate_limited',
      resourceType: 'auth_otp',
      outcome: 'rate_limited',
      clientIp,
    });
    return NextResponse.json(
      { error: quota.reason, retryAfterSec: quota.retryAfterSec },
      { status: 429 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    phone: phoneE164,
    options: { channel: 'sms' },
  });

  if (error) {
    return NextResponse.json({ error: 'Unable to dispatch OTP right now.' }, { status: 502 });
  }

  await logSecurityEvent({
    eventType: 'otp_dispatched',
    resourceType: 'auth_otp',
    outcome: 'allowed',
    clientIp,
  });

  return NextResponse.json({ ok: true, cooldownSec: 60 });
}
