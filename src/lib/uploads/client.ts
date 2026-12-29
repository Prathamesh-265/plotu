import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import type { DocTypeName } from '@/lib/uploads/shared';

async function post(url: string, body: object) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  return data;
}

/** Sign, upload direct to storage (bypasses Vercel's 4.5 MB body limit), then verify. */
export async function uploadPrivateDoc(listingId: string, docType: DocTypeName, file: File): Promise<string> {
  const { bucket, path, token } = await post('/api/uploads/sign', { listingId, docType });
  const { error } = await createBrowserSupabaseClient()
    .storage.from(bucket)
    .uploadToSignedUrl(path, token, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  await post('/api/uploads/complete', { listingId, docType, path });
  return path;
}
