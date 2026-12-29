import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logSecurityEvent } from '@/lib/security/audit';

function verifyCronSecret(authHeader: string | null): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected || !authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice('Bearer '.length).trim();
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(token, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Scheduled maintenance cron:
 * 1. Marks listings stale if not freshness-verified in >30 days; unpublishes expired listings.
 * 2. DPDP Rules 2025 compliance: purges raw KYC docs & consent videos 30 days post-expiry
 *    from private-kyc-docs storage bucket and stamps purged_at.
 */
export async function POST(request: NextRequest) {
  if (!verifyCronSecret(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'Unauthorized cron caller' }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();
  const nowIso = new Date().toISOString();
  const staleCutoffIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  // 1. Mark stale listings
  const { data: staleRows } = await admin
    .from('listings')
    .update({ is_stale: true, updated_at: nowIso })
    .lt('freshness_verified_at', staleCutoffIso)
    .eq('is_published', true)
    .eq('is_stale', false)
    .select('id');

  // 2. Unpublish expired listings
  const { data: expiredRows } = await admin
    .from('listings')
    .update({ is_published: false, updated_at: nowIso })
    .lt('expires_at', nowIso)
    .eq('is_published', true)
    .select('id');

  // 3. Purge raw KYC documents past 30-day post-expiry retention window (DPDP Rules 2025)
  const { data: docsToPurge } = await admin
    .from('listing_documents')
    .select('id, bucket_id, storage_path')
    .eq('is_raw_kyc', true)
    .is('purged_at', null)
    .lte('purge_after', nowIso)
    .limit(200);

  let purgedCount = 0;
  for (const doc of docsToPurge ?? []) {
    const { error: rmError } = await admin.storage.from(doc.bucket_id).remove([doc.storage_path]);
    if (!rmError) {
      await admin
        .from('listing_documents')
        .update({ purged_at: nowIso })
        .eq('id', doc.id);
      purgedCount += 1;
    }
  }

  await logSecurityEvent({
    eventType: 'cron_freshness_and_dpdp_purge',
    resourceType: 'system_cron',
    outcome: 'allowed',
    metadata: {
      marked_stale: staleRows?.length ?? 0,
      unpublished_expired: expiredRows?.length ?? 0,
      kyc_docs_purged: purgedCount,
    },
  });

  // Remove files that were uploaded but never passed the checks (no record after 24 h)
  let orphansRemoved = 0;
  const cutoff = Date.now() - 86_400_000;
  for (const name of ['private-kyc-docs', 'private-verification-proofs']) {
    const bucket = admin.storage.from(name);
    for (const user of (await bucket.list('', { limit: 1000 })).data ?? []) {
      for (const listing of (await bucket.list(user.name, { limit: 1000 })).data ?? []) {
        const folder = `${user.name}/${listing.name}`;
        for (const file of (await bucket.list(folder, { limit: 100 })).data ?? []) {
          if (!file.created_at || Date.parse(file.created_at) > cutoff) continue;
          const path = `${folder}/${file.name}`;
          const { data: row, error } = await admin
            .from('listing_documents').select('id').eq('storage_path', path).maybeSingle();
          if (error || row) continue; // when in doubt, keep the file
          if (!(await bucket.remove([path])).error) orphansRemoved++;
        }
      }
    }
  }

  return NextResponse.json({
    ok: true,
    orphans_removed: orphansRemoved,
    marked_stale: staleRows?.length ?? 0,
    unpublished_expired: expiredRows?.length ?? 0,
    kyc_docs_purged: purgedCount,
  });
}

// Vercel Cron calls with GET and `Authorization: Bearer $CRON_SECRET`
export const GET = POST;
