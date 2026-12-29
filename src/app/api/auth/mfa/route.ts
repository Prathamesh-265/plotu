import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { z } from 'zod';
import { requireRole, AuthError } from '@/lib/security/auth';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { checkSlidingRateLimit } from '@/lib/security/rate-limit';
import { logSecurityEvent } from '@/lib/security/audit';

const BodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('enroll') }),
  z.object({
    action: z.literal('verify'),
    factorId: z.string().uuid(),
    code: z.string().regex(/^\d{6}$/),
  }),
]);

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

function handleError(err: unknown) {
  if (err instanceof AuthError) return fail(err.message, err.statusCode);
  return fail('Internal server error', 500);
}

async function listFactors() {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  // data.totp holds verified factors only; data.all also holds abandoned setups
  return { supabase, verified: data.totp, all: data.all };
}

/** Two-factor status for the signed-in verifier/admin. */
export async function GET() {
  try {
    const actor = await requireRole(['verifier', 'admin']);
    const { verified } = await listFactors();
    return NextResponse.json({ aal: actor.aal, factorId: verified[0]?.id ?? null });
  } catch (err) {
    return handleError(err);
  }
}

/** Starts TOTP setup, or verifies a 6-digit code and upgrades the session to AAL2. */
export async function POST(request: NextRequest) {
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  try {
    const actor = await requireRole(['verifier', 'admin']);
    const parsed = BodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail('Enter the 6-digit code from your authenticator app.', 400);
    const body = parsed.data;

    if (!checkSlidingRateLimit(`mfa:${body.action}:${actor.userId}`, 5, 5 * 60_000).allowed) {
      return fail('Too many attempts. Wait 5 minutes and try again.', 429);
    }

    const { supabase, verified, all } = await listFactors();
    const log = (eventType: string, outcome: 'allowed' | 'denied') =>
      logSecurityEvent({ actorId: actor.userId, eventType, resourceType: 'auth_mfa', outcome, clientIp });

    if (body.action === 'enroll') {
      // A second authenticator must never be added from a password/OTP-only session
      if (verified.length > 0) return fail('Two-factor login is already set up.', 409);
      for (const stale of all.filter((f) => f.factor_type === 'totp' && f.status !== 'verified')) {
        await supabase.auth.mfa.unenroll({ factorId: stale.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        issuer: 'Plotu',
        friendlyName: `Plotu ${Date.now()}`,
      });
      if (error || !data) return fail('Could not start two-factor setup.', 400);
      await log('mfa_enroll_started', 'allowed');
      return NextResponse.json(
        { factorId: data.id, qr: await QRCode.toDataURL(data.totp.uri), secret: data.totp.secret },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Writes the new AAL2 session cookies on success
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: body.factorId,
      code: body.code,
    });
    await log(error ? 'mfa_verify_failed' : 'mfa_verify_success', error ? 'denied' : 'allowed');
    if (error) return fail('That code is wrong or expired. Try the current one.', 401);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
