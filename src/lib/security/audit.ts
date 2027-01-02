import 'server-only';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { hashIdentifier } from '@/lib/security/otp-limits';
import type { PlotuRole } from '@/lib/security/auth';

const SENSITIVE_KEY_PATTERN = /(otp|token|secret|password|authorization|cookie|signature)/i;

function redactSensitiveFields(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = redactSensitiveFields(value as Record<string, unknown>);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export async function logSecurityEvent(params: {
  actorId?: string | null;
  eventType: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: 'allowed' | 'denied' | 'rate_limited' | 'error';
  clientIp?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    const admin = createAdminSupabaseClient();
    await admin.from('security_access_logs').insert({
      actor_id: params.actorId ?? null,
      event_type: params.eventType,
      resource_type: params.resourceType,
      resource_id: params.resourceId ?? null,
      outcome: params.outcome,
      ip_hash: params.clientIp ? hashIdentifier(params.clientIp) : null,
      metadata: redactSensitiveFields(params.metadata ?? {}),
    });
  } catch {
    // Never crash request flow on telemetry fallback; structured stderr for CERT-In log collector
    console.error(JSON.stringify({ level: 'error', audit_fallback: params.eventType }));
  }
}

export async function logVerificationAudit(params: {
  ticketId: string;
  listingId: string;
  actorId: string;
  actorRole: PlotuRole;
  action: string;
  clientIp?: string;
  metadata?: Record<string, unknown>;
}) {
  const admin = createAdminSupabaseClient();
  await admin.from('verification_audit_logs').insert({
    ticket_id: params.ticketId,
    listing_id: params.listingId,
    actor_id: params.actorId,
    actor_role: params.actorRole,
    action: params.action,
    ip_hash: params.clientIp ? hashIdentifier(params.clientIp) : null,
    metadata: redactSensitiveFields(params.metadata ?? {}),
  });
}
