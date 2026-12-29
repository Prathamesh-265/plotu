import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyTurnstileToken } from '@/lib/security/turnstile';
import { checkSlidingRateLimit } from '@/lib/security/rate-limit';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { logSecurityEvent } from '@/lib/security/audit';

const EmailAuthSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('magic_otp'),
    email: z.string().trim().email().max(160),
    turnstileToken: z.string().min(5),
  }),
  z.object({
    mode: z.literal('verify_otp'),
    email: z.string().trim().email().max(160),
    token: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  }),
  z.object({
    mode: z.literal('password'),
    email: z.string().trim().email().max(160),
    password: z.string().min(10).max(128),
    turnstileToken: z.string().min(5),
  }),
]);

/**
 * Turnstile-protected, rate-limited Email Login (6-digit Email OTP or Password).
 * Never leaks account existence on errors.
 */
export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  const rate = checkSlidingRateLimit(`email-auth:${clientIp}`, 10, 15 * 60_000);
  if (!rate.allowed) {
    await logSecurityEvent({
      eventType: 'email_auth_rate_limited',
      resourceType: 'auth_email',
      outcome: 'rate_limited',
      clientIp,
    });
    return NextResponse.json(
      { error: 'Too many login attempts. Please wait 15 minutes.' },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = EmailAuthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid email login payload.' }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const data = parsed.data;

  if (data.mode === 'magic_otp') {
    const captchaOk = await verifyTurnstileToken(data.turnstileToken, clientIp);
    if (!captchaOk) {
      return NextResponse.json({ error: 'CAPTCHA verification failed.' }, { status: 403 });
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: data.email,
      options: { shouldCreateUser: true },
    });
    if (error) {
      return NextResponse.json({ error: 'Could not send verification code.' }, { status: 400 });
    }
    await logSecurityEvent({
      eventType: 'email_otp_dispatched',
      resourceType: 'auth_email',
      outcome: 'allowed',
      clientIp,
    });
    return NextResponse.json({ ok: true, message: 'If valid, a 6-digit code was sent to your email.' });
  }

  if (data.mode === 'verify_otp') {
    const { data: verifyData, error } = await supabase.auth.verifyOtp({
      email: data.email,
      token: data.token,
      type: 'email',
    });
    if (error || !verifyData.user) {
      await logSecurityEvent({
        eventType: 'email_otp_failed',
        resourceType: 'auth_email',
        outcome: 'denied',
        clientIp,
      });
      return NextResponse.json({ error: 'Invalid or expired code.' }, { status: 401 });
    }
    return NextResponse.json({ ok: true, userId: verifyData.user.id });
  }

  // Password mode (with Turnstile)
  const captchaOk = await verifyTurnstileToken(data.turnstileToken, clientIp);
  if (!captchaOk) {
    return NextResponse.json({ error: 'CAPTCHA verification failed.' }, { status: 403 });
  }

  const { data: pwData, error: pwError } = await supabase.auth.signInWithPassword({
    email: data.email,
    password: data.password,
  });

  if (pwError || !pwData.user) {
    await logSecurityEvent({
      eventType: 'email_password_login_failed',
      resourceType: 'auth_email',
      outcome: 'denied',
      clientIp,
    });
    // Generic message prevents email enumeration
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
  }

  await logSecurityEvent({
    actorId: pwData.user.id,
    eventType: 'email_password_login_success',
    resourceType: 'auth_email',
    outcome: 'allowed',
    clientIp,
  });

  return NextResponse.json({ ok: true, userId: pwData.user.id });
}
