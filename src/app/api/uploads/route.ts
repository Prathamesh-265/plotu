import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { requireAuth, verifyListingOwnership, AuthError } from '@/lib/security/auth';
import { validateAndSanitizeUpload } from '@/lib/security/upload-validator';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logSecurityEvent } from '@/lib/security/audit';

const MetaSchema = z.object({
  listingId: z.string().uuid(),
  docType: z.enum([
    'public_photo',
    'kyc_id',
    'ror_1b_passbook',
    'ec_igrs',
    'lp_rera',
    'consent_video',
    'proof_of_check',
  ]),
});

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

  try {
    const actor = await requireAuth();
    const formData = await request.formData();
    const file = formData.get('file');
    const parsedMeta = MetaSchema.safeParse({
      listingId: formData.get('listingId'),
      docType: formData.get('docType'),
    });

    if (!(file instanceof File) || !parsedMeta.success) {
      return NextResponse.json({ error: 'Missing file or invalid upload metadata' }, { status: 400 });
    }

    const { listingId, docType } = parsedMeta.data;

    // Proof-of-check uploads are strictly for MFA verifiers/admins; all other uploads require listing ownership
    if (docType === 'proof_of_check') {
      if (!['verifier', 'admin'].includes(actor.role) || actor.aal !== 'aal2') {
        throw new AuthError('MFA verifier role required for proof-of-check uploads', 403);
      }
    } else {
      await verifyListingOwnership(listingId, actor);
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const isPublicPhoto = docType === 'public_photo';

    const validated = await validateAndSanitizeUpload(rawBuffer, {
      isPublicPhoto,
      allowedMimes: isPublicPhoto
        ? ['image/jpeg', 'image/png', 'image/webp']
        : docType === 'consent_video'
        ? ['video/mp4']
        : ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    });

    const bucketId = isPublicPhoto
      ? 'public-land-photos'
      : docType === 'proof_of_check'
      ? 'private-verification-proofs'
      : 'private-kyc-docs';

    const fileId = crypto.randomUUID();
    const storagePath = `${actor.userId}/${listingId}/${docType}-${fileId}.${validated.extension}`;

    const admin = createAdminSupabaseClient();
    const { error: uploadError } = await admin.storage
      .from(bucketId)
      .upload(storagePath, validated.buffer, {
        contentType: validated.mimeType,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json({ error: 'Storage upload failed' }, { status: 500 });
    }

    if (isPublicPhoto) {
      const { data: pub } = admin.storage.from(bucketId).getPublicUrl(storagePath);
      return NextResponse.json({ ok: true, publicUrl: pub.publicUrl, storagePath }, { status: 201 });
    }

    // Raw KYC docs auto-purge 30 days after 60-day listing expiry (DPDP Rules 2025)
    const isRawKyc = docType === 'kyc_id' || docType === 'consent_video';
    const purgeAfter = isRawKyc
      ? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
      : null;

    await admin.from('listing_documents').insert({
      listing_id: listingId,
      uploaded_by: actor.userId,
      doc_type: docType,
      bucket_id: bucketId,
      storage_path: storagePath,
      mime_type: validated.mimeType,
      size_bytes: validated.sizeBytes,
      sha256_hex: validated.sha256Hex,
      is_raw_kyc: isRawKyc,
      purge_after: purgeAfter,
    });

    await logSecurityEvent({
      actorId: actor.userId,
      eventType: 'private_doc_uploaded',
      resourceType: 'listing_document',
      resourceId: listingId,
      outcome: 'allowed',
      clientIp,
      metadata: { docType, mime: validated.mimeType, sizeBytes: validated.sizeBytes },
    });

    return NextResponse.json({ ok: true, storagePath, sha256: validated.sha256Hex }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Upload rejected' },
      { status: 400 }
    );
  }
}
