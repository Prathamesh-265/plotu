import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

/** Sets a new password for the signed-in user. Forgot it? Sign in with the email code first. */
export async function POST(request: NextRequest) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  const { password } = await request.json().catch(() => ({}));
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    return NextResponse.json({ error: 'Use 10 to 128 characters' }, { status: 400 });
  }
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: 'Sign in with the email code first' }, { status: 401 });
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return NextResponse.json({ error: 'Could not change the password' }, { status: 400 });
  return NextResponse.json({ ok: true });
}
