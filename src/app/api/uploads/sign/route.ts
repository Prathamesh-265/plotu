import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { AuthError } from '@/lib/security/auth';
import { checkSlidingRateLimit } from '@/lib/security/rate-limit';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { authorizeUpload } from '@/lib/uploads/authorize';
import { DocType, bucketFor } from '@/lib/uploads/shared';

const Body = z.object({ listingId: z.string().uuid(), docType: DocType });

/** Issues a one-time URL so the browser uploads straight to private storage. */
export async function POST(request: NextRequest) {
  try {
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Invalid upload request' }, { status: 400 });
    const { listingId, docType } = parsed.data;
    const actor = await authorizeUpload(listingId, docType);

    if (!checkSlidingRateLimit(`upload:${actor.userId}`, 20, 10 * 60_000).allowed) {
      return NextResponse.json({ error: 'Too many uploads. Try again later.' }, { status: 429 });
    }

    const path = `${actor.userId}/${listingId}/${docType}-${crypto.randomUUID()}`;
    const { data, error } = await createAdminSupabaseClient()
      .storage.from(bucketFor(docType))
      .createSignedUploadUrl(path);
    if (error || !data) return NextResponse.json({ error: 'Could not start upload' }, { status: 500 });

    return NextResponse.json({ bucket: bucketFor(docType), path, token: data.token });
  } catch (err) {
    const status = err instanceof AuthError ? err.statusCode : 500;
    return NextResponse.json({ error: err instanceof AuthError ? err.message : 'Upload failed' }, { status });
  }
}
