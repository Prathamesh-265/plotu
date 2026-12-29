import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { logSecurityEvent } from '@/lib/security/audit';

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  await supabase.auth.signOut();

  if (user) {
    await logSecurityEvent({
      actorId: user.id,
      eventType: 'user_logout',
      resourceType: 'auth',
      outcome: 'allowed',
      clientIp,
    });
  }

  return NextResponse.json({ ok: true });
}
