import 'server-only';
import crypto from 'node:crypto';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const INDIAN_E164_REGEX = /^\+91[6-9]\d{9}$/;

export function isValidIndianPhoneE164(phone: string): boolean {
  return INDIAN_E164_REGEX.test(phone.trim());
}

export function hashIdentifier(raw: string): string {
  const salt = process.env.AUDIT_IP_SALT || 'plotu-dev-salt';
  return crypto.createHmac('sha256', salt).update(raw).digest('hex');
}

/**
 * Enforces anti-OTP pumping rules:
 * - 60-second resend cooldown per phone
 * - Max 5 OTPs per 24 hours per phone OR per IP (OTP_DAILY_LIMIT overrides it for testing)
 */
export async function checkAndRecordOtpRateLimit(
  phoneE164: string,
  clientIp: string
): Promise<{ allowed: boolean; retryAfterSec?: number; reason?: string }> {
  const admin = createAdminSupabaseClient();
  const phoneHash = hashIdentifier(phoneE164);
  const ipHash = hashIdentifier(clientIp);
  const now = Date.now();
  const since24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const dailyLimit = Number(process.env.OTP_DAILY_LIMIT) || 5;

  const { data: recentPhone } = await admin
    .from('otp_rate_limits')
    .select('requested_at')
    .eq('phone_hash', phoneHash)
    .gte('requested_at', since24h)
    .order('requested_at', { ascending: false });

  const phoneRows = recentPhone ?? [];
  if (phoneRows.length >= dailyLimit) {
    return { allowed: false, reason: `Daily OTP limit (${dailyLimit}/day) reached for this phone number.` };
  }

  const latest = phoneRows[0]?.requested_at;
  if (latest) {
    const elapsedSec = Math.floor((now - new Date(latest).getTime()) / 1000);
    if (elapsedSec < 60) {
      return {
        allowed: false,
        retryAfterSec: 60 - elapsedSec,
        reason: `Please wait ${60 - elapsedSec}s before requesting another OTP.`,
      };
    }
  }

  const { count: ipCount } = await admin
    .from('otp_rate_limits')
    .select('id', { count: 'exact', head: true })
    .eq('ip_hash', ipHash)
    .gte('requested_at', since24h);

  if ((ipCount ?? 0) >= dailyLimit) {
    return { allowed: false, reason: `Daily OTP limit (${dailyLimit}/day) reached for your network.` };
  }

  await admin.from('otp_rate_limits').insert({ phone_hash: phoneHash, ip_hash: ipHash });
  return { allowed: true };
}