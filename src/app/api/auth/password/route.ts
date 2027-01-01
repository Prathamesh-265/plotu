import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { checkSlidingRateLimit } from '@/lib/security/rate-limit';
import { logSecurityEvent } from '@/lib/security/audit';

const Body = z.object({ password: z.string().min(10).max(128) });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Sets a new password, only for someone who proved control of the email in the last 10 minutes. */
export async function POST(request: NextRequest) {
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  if (!checkSlidingRateLimit(`password:${clientIp}`, 5, 15 * 60_000).allowed) {
    return fail('Too many attempts. Please wait 15 minutes.', 429);
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('Use a password of at least 10 characters.', 400);

  const supabase = await createServerSupabaseClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user?.email) return fail('Verify your email code first.', 401);

  const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const recentCode = level?.currentAuthenticationMethods.some(
    (m) => typeof m !== 'string' && m.method === 'otp' && Date.now() / 1000 - m.timestamp < 600
  );
  if (!recentCode) return fail('Request a new email code to change your password.', 403);

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  await logSecurityEvent({
    actorId: userData.user.id,
    eventType: error ? 'password_reset_failed' : 'password_reset_success',
    resourceType: 'auth_email',
    outcome: error ? 'denied' : 'allowed',
    clientIp,
  });
  if (error) return fail('Could not change the password. Try a different one.', 400);
  return NextResponse.json({ ok: true });
}
