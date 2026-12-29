import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { AuthError } from '@/lib/security/auth';
import { logSecurityEvent } from '@/lib/security/audit';
import { validateAndSanitizeUpload } from '@/lib/security/upload-validator';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { authorizeUpload } from '@/lib/uploads/authorize';
import { DocType, bucketFor, mimesFor } from '@/lib/uploads/shared';

const Body = z.object({ listingId: z.string().uuid(), docType: DocType, path: z.string().max(300) });

/** Checks the stored file server-side; only a file that passes gets a database record. */
export async function POST(request: NextRequest) {
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  try {
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Invalid upload request' }, { status: 400 });
    const { listingId, docType, path } = parsed.data;
    const actor = await authorizeUpload(listingId, docType);

    const prefix = `${actor.userId}/${listingId}/${docType}-`;
    if (!path.startsWith(prefix) || !z.string().uuid().safeParse(path.slice(prefix.length)).success) {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const bucket = admin.storage.from(bucketFor(docType));
    const { data: existing } = await admin
      .from('listing_documents').select('id').eq('storage_path', path).maybeSingle();
    if (existing) return NextResponse.json({ ok: true, storagePath: path });

    const { data: blob, error } = await bucket.download(path);
    if (error || !blob) return NextResponse.json({ error: 'File not found' }, { status: 404 });

    try {
      const file = await validateAndSanitizeUpload(Buffer.from(await blob.arrayBuffer()), {
        isPublicPhoto: false,
        allowedMimes: [...mimesFor(docType)],
      });
      let body = file.buffer;
      if (file.mimeType.startsWith('image/')) {
        // Re-encode to strip EXIF (GPS, camera) before anyone views it
        body = await sharp(body).rotate().toBuffer();
        const { error: saveError } = await bucket.update(path, body, { contentType: file.mimeType });
        if (saveError) throw saveError;
      }

      const isRawKyc = docType === 'consent_video';
      const { error: insertError } = await admin.from('listing_documents').insert({
        listing_id: listingId,
        uploaded_by: actor.userId,
        doc_type: docType,
        bucket_id: bucketFor(docType),
        storage_path: path,
        mime_type: file.mimeType,
        size_bytes: body.length,
        sha256_hex: crypto.createHash('sha256').update(body).digest('hex'),
        is_raw_kyc: isRawKyc,
        purge_after: isRawKyc ? new Date(Date.now() + 90 * 86_400_000).toISOString() : null,
      });
      if (insertError) throw insertError;
    } catch (err) {
      await bucket.remove([path]); // never keep a file that failed the checks
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'File rejected' },
        { status: 400 }
      );
    }

    await logSecurityEvent({
      actorId: actor.userId,
      eventType: 'private_doc_uploaded',
      resourceType: 'listing_document',
      resourceId: listingId,
      outcome: 'allowed',
      clientIp,
      metadata: { docType },
    });
    return NextResponse.json({ ok: true, storagePath: path }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.statusCode : 500;
    return NextResponse.json({ error: err instanceof AuthError ? err.message : 'Upload failed' }, { status });
  }
}
